import XCTest
import StoreKit
import StoreKitTest

final class IQStoreKitTests: XCTestCase {
  let alice = "11111111-1111-4111-8111-111111111111"
  let bob = "22222222-2222-4222-8222-222222222222"
  let logic = "com.psychotechniplus.iq.logic"
  let spatial = "com.psychotechniplus.iq.spatial"
  private var updates: Task<Void, Never>?

  override func tearDown() {
    updates?.cancel()
    updates = nil
    super.tearDown()
  }

  func session() throws -> SKTestSession {
    print("STOREKIT_PHASE session-init")
    let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "IQProducts", withExtension: "storekit"))
    let session = try SKTestSession(contentsOf: url)
    session.resetToDefaultState()
    session.clearTransactions()
    session.disableDialogs = true
    session.storefront = "ISR"
    print("STOREKIT_PHASE session-ready")
    return session
  }
  func service(_ owner: String) async throws -> IQStoreService {
    let service = IQStoreService()
    try await service.setOwner(owner)
    updates = Task {
      for await update in StoreKit.Transaction.updates {
        if Task.isCancelled { return }
        _ = await service.consumeUpdate(update)
      }
    }
    return service
  }
  func waitOwnership(_ service: IQStoreService, owner: String, owned: Set<String>) async throws -> IQStoreSnapshot {
    for _ in 0..<60 {
      let result = try await service.snapshot(owner)
      if result.owned == owned { return result }
      try await Task.sleep(nanoseconds: 100_000_000)
    }
    let result = try await service.snapshot(owner)
    XCTAssertEqual(result.owned, owned)
    return result
  }

  @MainActor func testExactCatalogAndApplePrice() async throws {
    let session = try session()
    defer { session.clearTransactions() }
    let service = try await service(alice)
    let products = try await service.products()
    XCTAssertEqual(Set(products.compactMap { $0["id"] as? String }), IQStorePolicy.productIDs)
    XCTAssertTrue(products.allSatisfy { ($0["currencyCode"] as? String) == "ILS" })
    XCTAssertTrue(products.allSatisfy { ($0["price"] as? Double ?? 0) >= 40 })
  }

  @MainActor func testPurchaseSignsOwnerAndDuplicateDoesNotCharge() async throws {
    let session = try session()
    defer { session.clearTransactions() }
    let service = try await service(alice)
    let result = try await service.purchase(logic, owner: alice)
    XCTAssertEqual(result["status"] as? String, "purchased")
    let before = session.allTransactions().count
    let duplicate = try await service.purchase(logic, owner: alice)
    XCTAssertEqual(duplicate["status"] as? String, "alreadyOwned")
    XCTAssertEqual(session.allTransactions().count, before)
    let current = try await service.snapshot(alice)
    XCTAssertEqual(current.owned, [logic])
    for await result in StoreKit.Transaction.currentEntitlements {
      if case .verified(let transaction) = result, transaction.productID == logic {
        XCTAssertEqual(transaction.appAccountToken, UUID(uuidString: alice))
      }
    }
  }

  @MainActor func testMismatchedUserCannotRestoreOrBuyAgain() async throws {
    let session = try session()
    defer { session.clearTransactions() }
    let service = try await service(alice)
    _ = try await service.purchase(logic, owner: alice)
    let count = session.allTransactions().count
    try await service.setOwner(bob)
    let current = try await service.snapshot(bob)
    XCTAssertTrue(current.owned.isEmpty)
    XCTAssertEqual(current.blocked, [logic])
    do { _ = try await service.purchase(logic, owner: bob); XCTFail("cross-account purchase accepted") }
    catch { XCTAssertEqual(error as? IQStoreFailure, .ownershipConflict) }
    let restored = try await service.restore(bob)
    XCTAssertTrue(restored.owned.isEmpty)
    XCTAssertEqual(session.allTransactions().count, count)
    try await service.setOwner(alice)
    let original = try await service.restore(alice)
    XCTAssertEqual(original.owned, [logic])
  }

  @MainActor func testMissingAppAccountTokenCannotBeClaimed() async throws {
    let session = try session()
    defer { session.clearTransactions() }
    _ = try await session.buyProduct(identifier: logic, options: [])
    let service = try await service(alice)
    let current = try await service.snapshot(alice)
    XCTAssertTrue(current.owned.isEmpty)
    XCTAssertEqual(current.blocked, [logic])
    do { _ = try await service.purchase(logic, owner: alice); XCTFail("unbound purchase adopted") }
    catch { XCTAssertEqual(error as? IQStoreFailure, .ownershipConflict) }
  }

  @MainActor func testRefundRevokesAndRestoreCannotResurrect() async throws {
    let session = try session()
    defer { session.clearTransactions() }
    let service = try await service(alice)
    _ = try await service.purchase(logic, owner: alice)
    let transaction = try XCTUnwrap(session.allTransactions().first { $0.productIdentifier == logic })
    try session.refundTransaction(identifier: transaction.identifier)
    let current = try await waitOwnership(service, owner: alice, owned: [])
    XCTAssertTrue(current.owned.isEmpty)
    let restored = try await service.restore(alice)
    XCTAssertTrue(restored.owned.isEmpty)
    if let update = await StoreKit.Transaction.latest(for: logic) {
      let handled = await service.consumeUpdate(update)
      XCTAssertTrue(handled)
    }
  }

  @MainActor func testPendingApprovalGrantsOnlyAfterAppleApproves() async throws {
    let session = try session()
    defer { session.clearTransactions() }
    session.askToBuyEnabled = true
    let service = try await service(alice)
    let result = try await service.purchase(spatial, owner: alice)
    XCTAssertEqual(result["status"] as? String, "pending")
    let before = try await service.snapshot(alice)
    XCTAssertTrue(before.owned.isEmpty)
    let transaction = try XCTUnwrap(session.allTransactions().first { $0.productIdentifier == spatial })
    try session.approveAskToBuyTransaction(identifier: transaction.identifier)
    let approved = try await waitOwnership(service, owner: alice, owned: [spatial])
    XCTAssertEqual(approved.owned, [spatial])
  }

  @MainActor func testCancellationDoesNotGrant() async throws {
    executionTimeAllowance = 180
    let session = try session()
    defer { session.clearTransactions() }
    let service = try await service(alice)
    print("STOREKIT_PHASE cancellation-warm-catalog")
    let products = try await service.products()
    XCTAssertEqual(products.count, 3)
    print("STOREKIT_PHASE cancellation-inject")
    try await session.setSimulatedError(.generic(.userCancelled), forAPI: .purchase)
    print("STOREKIT_PHASE cancellation-purchase")
    let result = try await service.purchase(logic, owner: alice)
    print("STOREKIT_PHASE cancellation-returned")
    XCTAssertEqual(result["status"] as? String, "cancelled")
    let current = try await service.snapshot(alice)
    XCTAssertTrue(current.owned.isEmpty)
  }

  @MainActor func testRestoreCancellationPreservesExistingOwnership() async throws {
    let session = try session()
    defer { session.clearTransactions() }
    let service = try await service(alice)
    _ = try await service.purchase(logic, owner: alice)
    try await session.setSimulatedError(.generic(.userCancelled), forAPI: .appStoreSync)
    do { _ = try await service.restore(alice); XCTFail("cancelled restore was reported successful") }
    catch { XCTAssertEqual(error as? IQStoreFailure, .cancelled) }
    let current = try await service.snapshot(alice)
    XCTAssertEqual(current.owned, [logic])
  }

  func testDocumentedCancellationErrorVariants() {
    XCTAssertTrue(IQStoreService.isCancellation(StoreKitError.userCancelled))
    XCTAssertTrue(IQStoreService.isCancellation(SKError(.paymentCancelled)))
    XCTAssertTrue(IQStoreService.isCancellation(StoreKitError.systemError(SKError(.paymentCancelled))))
    XCTAssertFalse(IQStoreService.isCancellation(StoreKitError.networkError(URLError(.notConnectedToInternet))))
    XCTAssertFalse(IQStoreService.isCancellation(IQStoreFailure.verificationFailed))
  }

  @MainActor func testLogoutAndWrongSKUFailClosed() async throws {
    let session = try session()
    defer { session.clearTransactions() }
    let service = try await service(alice)
    do { _ = try await service.purchase("com.psychotechniplus.premium.lifetime", owner: alice); XCTFail("premium must remain separate") }
    catch { XCTAssertEqual(error as? IQStoreFailure, .unavailable) }
    try await service.setOwner(nil)
    do { _ = try await service.snapshot(alice); XCTFail("logged out ownership accepted") }
    catch { XCTAssertEqual(error as? IQStoreFailure, .ownerChanged) }
    XCTAssertTrue(session.allTransactions().isEmpty)
  }

  func testUnverifiedRevokedExpiredAndWrongTokenPolicy() throws {
    let owner = try XCTUnwrap(UUID(uuidString: alice))
    XCTAssertThrowsError(try IQStorePolicy.ownership(productID: logic, verified: false, nonConsumable: true,
      revoked: false, expires: false, upgraded: false, token: owner, owner: owner))
    for flags in [(true, false, false), (false, true, false), (false, false, true)] {
      XCTAssertEqual(try IQStorePolicy.ownership(productID: logic, verified: true, nonConsumable: true,
        revoked: flags.0, expires: flags.1, upgraded: flags.2, token: owner, owner: owner), .inactive)
    }
    XCTAssertEqual(try IQStorePolicy.ownership(productID: logic, verified: true, nonConsumable: true,
      revoked: false, expires: false, upgraded: false, token: UUID(uuidString: bob), owner: owner), .otherOwner)
    XCTAssertFalse(IQStorePolicy.validPrice(Decimal(9.9), currency: "ILS"))
  }
}

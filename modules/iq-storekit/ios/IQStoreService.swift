import Foundation
import StoreKit

struct IQStoreSnapshot {
  let owner: UUID
  var owned: Set<String> = []
  var blocked: Set<String> = []
  var transactions: [[String: Any]] = []
  var dictionary: [String: Any] {
    ["ownerId": owner.uuidString.lowercased(), "verified": true,
     "ownedProductIds": owned.sorted(), "blockedProductIds": blocked.sorted(),
     "transactions": transactions.filter { owned.contains($0["productId"] as? String ?? "") },
     "canMakePayments": AppStore.canMakePayments]
  }
}

actor IQStoreService {
  private var owner: UUID?
  private var generation = 0
  private var busy = false

  static func isCancellation(_ error: Error, depth: Int = 0) -> Bool {
    guard depth < 4 else { return false }
    if (error as? SKError)?.code == .paymentCancelled { return true }
    if let error = error as? StoreKitError {
      switch error {
      case .userCancelled: return true
      case .systemError(let underlying): return isCancellation(underlying, depth: depth + 1)
      default: return false
      }
    }
    return false
  }

  func setOwner(_ value: String?) throws {
    let parsed: UUID?
    if let value {
      guard let id = UUID(uuidString: value), id.uuidString != "00000000-0000-0000-0000-000000000000" else {
        throw IQStoreFailure.ownerRequired
      }
      parsed = id
    } else { parsed = nil }
    if owner != parsed { owner = parsed; generation += 1 }
  }

  private func context(_ value: String) throws -> (UUID, Int) {
    guard let id = UUID(uuidString: value), owner == id else { throw IQStoreFailure.ownerChanged }
    return (id, generation)
  }
  private func validate(_ id: UUID, _ revision: Int) throws {
    guard owner == id, generation == revision else { throw IQStoreFailure.ownerChanged }
  }
  private func classify(_ transaction: StoreKit.Transaction, owner: UUID, verified: Bool = true) throws -> IQStorePolicy.Ownership {
    try IQStorePolicy.ownership(productID: transaction.productID, verified: verified,
      nonConsumable: transaction.productType == .nonConsumable,
      revoked: transaction.revocationDate != nil, expires: transaction.expirationDate != nil,
      upgraded: transaction.isUpgraded, token: transaction.appAccountToken, owner: owner)
  }
  private func verified(_ result: VerificationResult<StoreKit.Transaction>, owner: UUID) throws -> StoreKit.Transaction? {
    switch result {
    case .verified(let transaction): return transaction
    case .unverified(let transaction, _):
      _ = try classify(transaction, owner: owner, verified: false)
      return nil
    }
  }

  func products() async throws -> [[String: Any]] {
    let products = try await Product.products(for: IQStorePolicy.productIDs)
    return products.filter {
      IQStorePolicy.productIDs.contains($0.id) && $0.type == .nonConsumable &&
      IQStorePolicy.validPrice($0.price, currency: $0.priceFormatStyle.currencyCode)
    }.map {
      ["id": $0.id, "price": NSDecimalNumber(decimal: $0.price).doubleValue,
       "priceString": $0.displayPrice, "currencyCode": $0.priceFormatStyle.currencyCode]
    }
  }

  func snapshot(_ value: String) async throws -> IQStoreSnapshot {
    let (id, revision) = try context(value)
    var result = IQStoreSnapshot(owner: id)
    for await verification in StoreKit.Transaction.currentEntitlements {
      try validate(id, revision)
      guard let transaction = try verified(verification, owner: id) else { continue }
      switch try classify(transaction, owner: id) {
      case .owned:
        result.owned.insert(transaction.productID)
        var evidence: [String: Any] = ["productId": transaction.productID, "transactionId": String(transaction.id)]
        if #available(iOS 16.0, *) { evidence["sandbox"] = transaction.environment != .production }
        result.transactions.append(evidence)
      case .otherOwner: result.blocked.insert(transaction.productID)
      case .unrelated, .inactive: break
      }
    }
    try validate(id, revision)
    // Ambiguous ownership must never unlock or initiate another charge.
    result.owned.subtract(result.blocked)
    return result
  }

  func purchase(_ productID: String, owner value: String) async throws -> [String: Any] {
    let (id, revision) = try context(value)
    guard !busy else { throw IQStoreFailure.busy }
    guard IQStorePolicy.productIDs.contains(productID), AppStore.canMakePayments else { throw IQStoreFailure.unavailable }
    busy = true
    defer { busy = false }
    let before = try await snapshot(value)
    try validate(id, revision)
    if before.owned.contains(productID) { return ["status": "alreadyOwned", "snapshot": before.dictionary] }
    guard !before.blocked.contains(productID) else { throw IQStoreFailure.ownershipConflict }
    let matching = try await Product.products(for: [productID]).filter { $0.id == productID }
    try validate(id, revision)
    guard matching.count == 1, let product = matching.first, product.type == .nonConsumable,
          IQStorePolicy.validPrice(product.price, currency: product.priceFormatStyle.currencyCode) else {
      throw IQStoreFailure.unavailable
    }
    // The stable authenticated account UUID is signed by Apple into the transaction.
    let result: Product.PurchaseResult
    do { result = try await product.purchase(options: [.appAccountToken(id)]) }
    catch {
      try validate(id, revision)
      if Self.isCancellation(error) { return ["status": "cancelled"] }
      throw error
    }
    try validate(id, revision)
    switch result {
    case .userCancelled: return ["status": "cancelled"]
    case .pending: return ["status": "pending"]
    case .success(let verification):
      guard let transaction = try verified(verification, owner: id), transaction.productID == productID,
            try classify(transaction, owner: id) == .owned else { throw IQStoreFailure.verificationFailed }
      let current = try await snapshot(value)
      try validate(id, revision)
      guard current.owned.contains(productID) else { throw IQStoreFailure.verificationFailed }
      await transaction.finish()
      try validate(id, revision)
      return ["status": "purchased", "snapshot": current.dictionary]
    @unknown default: throw IQStoreFailure.verificationFailed
    }
  }

  func restore(_ value: String) async throws -> IQStoreSnapshot {
    let (id, revision) = try context(value)
    guard !busy else { throw IQStoreFailure.busy }
    busy = true
    defer { busy = false }
    do { try await AppStore.sync() }
    catch {
      try validate(id, revision)
      if Self.isCancellation(error) { throw IQStoreFailure.cancelled }
      throw error
    }
    try validate(id, revision)
    return try await snapshot(value)
  }

  // Revocation/pending approval is observed even when the IQ screen is closed.
  // Ignore unrelated premium transactions; RevenueCat owns their lifecycle.
  func consumeUpdate(_ verification: VerificationResult<StoreKit.Transaction>) async -> Bool {
    guard let id = owner else { return false }
    let revision = generation
    switch verification {
    case .unverified(let transaction, _): return IQStorePolicy.productIDs.contains(transaction.productID)
    case .verified(let transaction):
      guard IQStorePolicy.productIDs.contains(transaction.productID) else { return false }
      if (try? classify(transaction, owner: id)) == .owned,
         let current = try? await snapshot(id.uuidString), current.owned.contains(transaction.productID),
         owner == id, generation == revision { await transaction.finish() }
      return true
    }
  }
}

import Foundation

enum IQStoreFailure: String, LocalizedError {
  case ownerRequired = "IQ_OWNER_REQUIRED"
  case ownerChanged = "IQ_OWNER_CHANGED"
  case busy = "IQ_BUSY"
  case unavailable = "IQ_UNAVAILABLE"
  case ownershipConflict = "IQ_OWNERSHIP_CONFLICT"
  case verificationFailed = "IQ_VERIFICATION_FAILED"
  case cancelled = "IQ_USER_CANCELLED"
  var errorDescription: String? { rawValue }
}

// This policy is shared by the production StoreKit actor and native tests.
enum IQStorePolicy {
  static let productIDs: Set<String> = [
    "com.psychotechniplus.iq.logic",
    "com.psychotechniplus.iq.sequences",
    "com.psychotechniplus.iq.spatial"
  ]
  enum Ownership: Equatable { case unrelated, inactive, owned, otherOwner }
  static func ownership(productID: String, verified: Bool, nonConsumable: Bool,
                        revoked: Bool, expires: Bool, upgraded: Bool,
                        token: UUID?, owner: UUID) throws -> Ownership {
    guard productIDs.contains(productID) else { return .unrelated }
    guard verified else { throw IQStoreFailure.verificationFailed }
    guard nonConsumable, !revoked, !expires, !upgraded else { return .inactive }
    return token == owner ? .owned : .otherOwner
  }
  static func validPrice(_ price: Decimal, currency: String) -> Bool {
    price > 0 && !currency.isEmpty && (currency != "ILS" || price >= 40)
  }
}

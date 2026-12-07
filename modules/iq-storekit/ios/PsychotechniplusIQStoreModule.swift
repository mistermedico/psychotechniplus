import ExpoModulesCore
import StoreKit

public final class PsychotechniplusIQStoreModule: Module {
  private let service = IQStoreService()
  private var observer: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("PsychotechniplusIQStore")
    Events("entitlementsChanged")
    OnCreate { [weak self] in
      guard let self else { return }
      self.observer = Task { [weak self] in
        for await update in StoreKit.Transaction.updates {
          guard !Task.isCancelled, let self else { return }
          if await self.service.consumeUpdate(update) { self.sendEvent("entitlementsChanged", [:]) }
        }
      }
    }
    OnDestroy { [weak self] in self?.observer?.cancel(); self?.observer = nil }
    AsyncFunction("setOwner") { (owner: String?) in try await self.service.setOwner(owner) }
    AsyncFunction("getProducts") { try await self.service.products() }
    AsyncFunction("currentEntitlements") { (owner: String) in try await self.service.snapshot(owner).dictionary }
    AsyncFunction("purchase") { (productID: String, owner: String) in try await self.service.purchase(productID, owner: owner) }
    AsyncFunction("restore") { (owner: String) in try await self.service.restore(owner).dictionary }
  }
}

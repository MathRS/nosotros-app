import ExpoModulesCore
import WidgetKit

public class CompartilhadoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Compartilhado")

    Function("salvarResumo") { (json: String) in
      UserDefaults(suiteName: "group.com.jovenssarados.pelasalmas")?.set(json, forKey: "resumo")
      WidgetCenter.shared.reloadAllTimelines()
    }
  }
}

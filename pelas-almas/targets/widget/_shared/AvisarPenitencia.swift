import AppIntents
import UserNotifications

// Usada pela automação do Atalhos "Quando [app] for aberto". Só avisa nos dias de restrição.
struct AvisarPenitencia: AppIntent {
  static let title: LocalizedStringResource = "Avisar penitência"
  static let description = IntentDescription("Avisa quando hoje é dia de penitência. Nos outros dias não faz nada.")
  static let openAppWhenRun = false

  func perform() async throws -> some IntentResult {
    guard let dia = Resumo.dia(), dia.avisoApps else { return .result() }
    let conteudo = UNMutableNotificationContent()
    conteudo.title = "Pelas Almas"
    conteudo.body = "Hoje é dia de penitência pelas almas: " + dia.penitencias.map(\.titulo).joined(separator: " · ")
    try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "aviso", content: conteudo, trigger: nil))
    return .result()
  }
}

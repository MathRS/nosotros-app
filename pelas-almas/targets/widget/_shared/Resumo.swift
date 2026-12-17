import Foundation

// Mesmo formato do tipo Dia em src/regras.ts, gravado pelo app em JSON.
struct DiaResumo: Codable {
  struct Festa: Codable { let nome: String; let grau: String }
  struct Penitencia: Codable { let id: String; let titulo: String; let texto: String? }
  let data: String
  let festa: Festa?
  let penitencias: [Penitencia]
  let avisoApps: Bool
}

enum Resumo {
  static let grupo = "group.com.jovenssarados.pelasalmas"

  static func dia(_ data: Date = Date()) -> DiaResumo? {
    guard let json = UserDefaults(suiteName: grupo)?.string(forKey: "resumo"),
          let dias = try? JSONDecoder().decode([DiaResumo].self, from: Data(json.utf8)) else { return nil }
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.dateFormat = "yyyy-MM-dd"
    let chave = f.string(from: data)
    return dias.first { $0.data == chave }
  }
}

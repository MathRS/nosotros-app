import SwiftUI
import WidgetKit

struct Entrada: TimelineEntry {
  let date: Date
  let dia: DiaResumo?
}

struct Provedor: TimelineProvider {
  func placeholder(in context: Context) -> Entrada { Entrada(date: Date(), dia: nil) }
  func getSnapshot(in context: Context, completion: @escaping (Entrada) -> Void) {
    completion(Entrada(date: Date(), dia: Resumo.dia()))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<Entrada>) -> Void) {
    let agora = Date()
    let meiaNoite = Calendar.current.startOfDay(for: agora.addingTimeInterval(86400))
    completion(Timeline(entries: [Entrada(date: agora, dia: Resumo.dia(agora)), Entrada(date: meiaNoite, dia: Resumo.dia(meiaNoite))], policy: .after(meiaNoite)))
  }
}

struct VistaHoje: View {
  let entrada: Entrada
  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(entrada.date.formatted(.dateTime.weekday(.wide).day().month(.wide).locale(Locale(identifier: "pt_BR"))))
        .font(.caption).foregroundStyle(.secondary)
      if let dia = entrada.dia {
        if let festa = dia.festa { Text(festa.nome).font(.caption.bold()) }
        ForEach(dia.penitencias.prefix(4), id: \.id) { p in
          Text("• \(p.titulo)").font(.caption).lineLimit(1)
        }
      } else {
        Text("Abra o Pelas Almas").font(.caption)
      }
      Spacer(minLength: 0)
    }
    .containerBackground(.fill.tertiary, for: .widget)
  }
}

@main
struct PelasAlmasWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "PelasAlmasHoje", provider: Provedor()) { VistaHoje(entrada: $0) }
      .configurationDisplayName("Penitências de hoje")
      .description("As penitências do dia e a festa, quando houver.")
      .supportedFamilies([.systemSmall, .systemMedium])
  }
}

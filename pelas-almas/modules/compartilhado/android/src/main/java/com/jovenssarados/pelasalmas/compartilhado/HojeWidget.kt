package com.jovenssarados.pelasalmas.compartilhado

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class HojeWidget : AppWidgetProvider() {
  override fun onUpdate(ctx: Context, manager: AppWidgetManager, ids: IntArray) = atualizarTodos(ctx)

  companion object {
    fun atualizarTodos(ctx: Context) {
      val manager = AppWidgetManager.getInstance(ctx)
      val ids = manager.getAppWidgetIds(ComponentName(ctx, HojeWidget::class.java))
      if (ids.isEmpty()) return
      val dia = Resumo.hoje(ctx)
      val v = RemoteViews(ctx.packageName, R.layout.widget_hoje)
      v.setTextViewText(R.id.data, SimpleDateFormat("EEEE, d 'de' MMMM", Locale.forLanguageTag("pt-BR")).format(Date()))
      v.setTextViewText(R.id.festa, dia?.optJSONObject("festa")?.optString("nome") ?: "")
      v.setTextViewText(R.id.penitencias, dia?.let { Resumo.titulos(it).take(4).joinToString("\n") { t -> "• $t" } } ?: "Abra o Pelas Almas")
      ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let {
        v.setOnClickPendingIntent(R.id.penitencias, PendingIntent.getActivity(ctx, 0, it, PendingIntent.FLAG_IMMUTABLE))
      }
      manager.updateAppWidget(ids, v)
    }
  }
}

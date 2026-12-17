package com.jovenssarados.pelasalmas.compartilhado

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.core.app.NotificationCompat
import java.util.Calendar

// Meia-noite e boot: atualiza o widget e liga/desliga o monitor conforme o dia.
class AgendadorMonitor : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) = atualizar(ctx)

  companion object {
    fun atualizar(ctx: Context) {
      HojeWidget.atualizarTodos(ctx)
      agendarMeiaNoite(ctx)
      val ativo = Resumo.hoje(ctx)?.optBoolean("avisoApps") == true &&
        Resumo.appsEscolhidos(ctx).isNotEmpty() && Resumo.temAcessoUso(ctx)
      // shortcut: sem aviso no Android 7 (API 24-25); exigir API 26 se alguém do grupo usar.
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val servico = Intent(ctx, MonitorService::class.java)
      if (!ativo) { ctx.stopService(servico); return }
      try {
        ctx.startForegroundService(servico)
      } catch (e: Exception) {
        // Android 12+ pode bloquear o início em segundo plano: pede um toque para abrir o app.
        pedirToque(ctx)
      }
    }

    private fun agendarMeiaNoite(ctx: Context) {
      val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      val quando = Calendar.getInstance().apply {
        add(Calendar.DAY_OF_YEAR, 1); set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 1); set(Calendar.SECOND, 0)
      }.timeInMillis
      val pi = PendingIntent.getBroadcast(
        ctx, 0, Intent(ctx, AgendadorMonitor::class.java).setAction("com.jovenssarados.pelasalmas.MEIA_NOITE"),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms())
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, pi)
      else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, pi)
    }

    @RequiresApi(Build.VERSION_CODES.O)
    private fun pedirToque(ctx: Context) {
      val nm = ctx.getSystemService(NotificationManager::class.java)
      nm.createNotificationChannel(NotificationChannel("avisos", "Avisos de penitência", NotificationManager.IMPORTANCE_HIGH))
      val abrir = PendingIntent.getActivity(ctx, 0, ctx.packageManager.getLaunchIntentForPackage(ctx.packageName), PendingIntent.FLAG_IMMUTABLE)
      nm.notify(3, NotificationCompat.Builder(ctx, "avisos")
        .setSmallIcon(ctx.applicationInfo.icon)
        .setContentTitle("Pelas Almas")
        .setContentText("Hoje é dia de penitência. Toque para ativar os avisos.")
        .setContentIntent(abrir).setAutoCancel(true).build())
    }
  }
}

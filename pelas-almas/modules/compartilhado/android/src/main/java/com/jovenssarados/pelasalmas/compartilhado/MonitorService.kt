package com.jovenssarados.pelasalmas.compartilhado

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.annotation.RequiresApi
import androidx.core.app.NotificationCompat

// Roda só nos dias com aviso: verifica o app em primeiro plano a cada 3 s.
@RequiresApi(Build.VERSION_CODES.O)
class MonitorService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private val ultimos = mutableMapOf<String, Long>()
  private var desde = System.currentTimeMillis()

  private val verificar = object : Runnable {
    override fun run() {
      val dia = Resumo.hoje(this@MonitorService)
      if (dia?.optBoolean("avisoApps") != true) { stopSelf(); return }
      val agora = System.currentTimeMillis()
      val escolhidos = Resumo.appsEscolhidos(this@MonitorService)
      val eventos = (getSystemService(USAGE_STATS_SERVICE) as UsageStatsManager).queryEvents(desde, agora)
      val e = UsageEvents.Event()
      while (eventos.getNextEvent(e)) {
        @Suppress("DEPRECATION")
        if (e.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND && e.packageName in escolhidos && deveAvisar(ultimos[e.packageName], agora)) {
          ultimos[e.packageName] = agora
          avisar(Resumo.titulos(dia).joinToString(" · "))
        }
      }
      desde = agora
      handler.postDelayed(this, 3000)
    }
  }

  override fun onCreate() {
    super.onCreate()
    val nm = getSystemService(NotificationManager::class.java)
    nm.createNotificationChannel(NotificationChannel("monitor", "Penitência ativa", NotificationManager.IMPORTANCE_LOW))
    nm.createNotificationChannel(NotificationChannel("avisos", "Avisos de penitência", NotificationManager.IMPORTANCE_HIGH))
    val fixa = NotificationCompat.Builder(this, "monitor")
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("Penitência pelas almas ativa hoje")
      .setOngoing(true).build()
    if (Build.VERSION.SDK_INT >= 34) startForeground(1, fixa, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    else startForeground(1, fixa)
    handler.post(verificar)
  }

  private fun avisar(texto: String) {
    getSystemService(NotificationManager::class.java).notify(2, NotificationCompat.Builder(this, "avisos")
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("Hoje é dia de penitência pelas almas")
      .setContentText(texto)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true).build())
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int) = START_STICKY
  override fun onDestroy() { handler.removeCallbacks(verificar); super.onDestroy() }
  override fun onBind(intent: Intent?) = null
}

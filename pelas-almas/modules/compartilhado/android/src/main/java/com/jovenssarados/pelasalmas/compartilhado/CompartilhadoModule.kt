package com.jovenssarados.pelasalmas.compartilhado

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CompartilhadoModule : Module() {
  private val ctx: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun abrir(intent: Intent) = ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

  override fun definition() = ModuleDefinition {
    Name("Compartilhado")

    Function("salvarResumo") { json: String ->
      Resumo.prefs(ctx).edit().putString("resumo", json).apply()
      AgendadorMonitor.atualizar(ctx)
    }

    Function("listarApps") {
      val pm = ctx.packageManager
      pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
        .map { mapOf("pacote" to it.activityInfo.packageName, "nome" to it.loadLabel(pm).toString()) }
        .filter { it["pacote"] != ctx.packageName }
        .distinctBy { it["pacote"] }
        .sortedBy { it["nome"]!!.lowercase() }
    }

    Function("appsEscolhidos") { Resumo.appsEscolhidos(ctx).toList() }

    Function("salvarAppsEscolhidos") { pacotes: List<String> ->
      Resumo.prefs(ctx).edit().putStringSet("apps", pacotes.toSet()).apply()
      AgendadorMonitor.atualizar(ctx)
    }

    Function("temAcessoUso") { Resumo.temAcessoUso(ctx) }
    Function("abrirConfigAcessoUso") { abrir(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }

    Function("temAlarmeExato") {
      Build.VERSION.SDK_INT < Build.VERSION_CODES.S || (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()
    }
    Function("abrirConfigAlarme") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
        abrir(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${ctx.packageName}")))
    }
  }
}

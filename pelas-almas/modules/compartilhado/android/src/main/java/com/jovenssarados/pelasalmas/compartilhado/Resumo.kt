package com.jovenssarados.pelasalmas.compartilhado

import android.app.AppOpsManager
import android.content.Context
import android.os.Build
import android.os.Process
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// Lê o JSON Dia[] gravado pelo app (src/regras.ts).
object Resumo {
  fun prefs(ctx: Context) = ctx.getSharedPreferences("pelasalmas", Context.MODE_PRIVATE)

  fun hoje(ctx: Context): JSONObject? {
    val json = prefs(ctx).getString("resumo", null) ?: return null
    val chave = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    val dias = JSONArray(json)
    return (0 until dias.length()).map { dias.getJSONObject(it) }.firstOrNull { it.getString("data") == chave }
  }

  fun titulos(dia: JSONObject): List<String> {
    val p = dia.getJSONArray("penitencias")
    return (0 until p.length()).map { p.getJSONObject(it).getString("titulo") }
  }

  fun appsEscolhidos(ctx: Context): Set<String> = prefs(ctx).getStringSet("apps", emptySet()) ?: emptySet()

  fun temAcessoUso(ctx: Context): Boolean {
    val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val modo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    else @Suppress("DEPRECATION") ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    return modo == AppOpsManager.MODE_ALLOWED
  }
}

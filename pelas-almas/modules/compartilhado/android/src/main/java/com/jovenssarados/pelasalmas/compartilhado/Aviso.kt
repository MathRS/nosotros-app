package com.jovenssarados.pelasalmas.compartilhado

const val INTERVALO_AVISO_MS = 10 * 60 * 1000L

// No máximo um aviso a cada 10 minutos por app.
fun deveAvisar(ultimo: Long?, agora: Long): Boolean = ultimo == null || agora - ultimo >= INTERVALO_AVISO_MS

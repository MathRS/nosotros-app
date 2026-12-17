package com.jovenssarados.pelasalmas.compartilhado

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AvisoTest {
  @Test fun primeiroAvisoSempre() = assertTrue(deveAvisar(null, 0))
  @Test fun noveMinutosNao() = assertFalse(deveAvisar(0, 9 * 60 * 1000L))
  @Test fun dezMinutosSim() = assertTrue(deveAvisar(0, 10 * 60 * 1000L))
}

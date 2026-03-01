export function tempoParaSegundos(tempo: string) {
  const [minutosTexto, segundosTexto] = tempo.split(":");
  const minutos = Number(minutosTexto ?? 0);
  const segundos = Number(segundosTexto ?? 0);

  if (Number.isNaN(minutos) || Number.isNaN(segundos) || segundos > 59 || minutos < 0 || segundos < 0) {
    return 0;
  }

  return minutos * 60 + segundos;
}

export function segundosParaTempo(totalSegundos: number) {
  const segundosNormalizados = Math.max(0, Math.floor(totalSegundos));
  const minutos = Math.floor(segundosNormalizados / 60);
  const segundos = segundosNormalizados % 60;
  return `${String(minutos).padStart(2, "0")}:${String(segundos).padStart(2, "0")}`;
}

export function paceMinPorKm(distanciaKm: number, tempoTotal: string) {
  const totalSegundos = tempoParaSegundos(tempoTotal);

  if (distanciaKm <= 0 || totalSegundos <= 0) {
    return 0;
  }

  return totalSegundos / 60 / distanciaKm;
}

export function paceFormatado(distanciaKm: number, tempoTotal: string) {
  const pace = paceMinPorKm(distanciaKm, tempoTotal);

  if (pace <= 0) {
    return "--:--";
  }

  const minutos = Math.floor(pace);
  const segundos = Math.round((pace - minutos) * 60);
  const segundosAjustados = segundos === 60 ? 0 : segundos;
  const minutosAjustados = segundos === 60 ? minutos + 1 : minutos;

  return `${String(minutosAjustados).padStart(2, "0")}:${String(segundosAjustados).padStart(2, "0")}`;
}

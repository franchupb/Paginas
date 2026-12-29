export const DEFAULT_OUTLIER_DEVIATION = 0.18;
export const DEFAULT_GROUP_MARGIN_SECONDS = 1.5;

const finitePositive = value => Number.isFinite(Number(value)) && Number(value) > 0;

export function readRawBlocks(record) {
  if (Array.isArray(record?.bloques) && record.bloques.length) {
    return record.bloques.map(block => block?.tiempo);
  }
  return Array.isArray(record?.pasadas) ? [...record.pasadas] : [];
}

export function median(values) {
  const sorted = values.filter(finitePositive).map(Number).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function analyzeRecord(record, criterion = "average", options = {}) {
  const raw = readRawBlocks(record);
  const valid = raw.filter(finitePositive).map(Number);
  const center = median(valid);
  const threshold = Math.max(0, Number(options.outlierDeviation ?? DEFAULT_OUTLIER_DEVIATION));
  const outliers = center === null || valid.length < 3 ? [] : valid.filter(value => Math.abs(value - center) / center > threshold);
  const validated = record?.outliersValidados === true || options.validatedOutliers?.has?.(String(record?.id));
  const included = validated ? valid : valid.filter(value => !outliers.includes(value));
  let value = null;

  if (criterion === "first" || criterion === "last") {
    // Strict: never replace a missing first/last block with another valid block.
    const edge = criterion === "first" ? raw[0] : raw[raw.length - 1];
    value = finitePositive(edge) ? Number(edge) : null;
  } else if (criterion === "total") {
    value = valid.length ? valid.reduce((sum, item) => sum + item, 0) : null;
  } else if (criterion === "average") {
    value = median(included);
  }

  return {
    id: String(record?.id ?? ""),
    value,
    median: center,
    validBlocks: valid,
    includedBlocks: criterion === "average" ? included : valid,
    outliers,
    outliersValidated: validated,
    excludedOutliers: criterion === "average" && !validated ? outliers : [],
    criterion
  };
}

function chooseCuts(scored, margin, windowSize) {
  const n = scored.length;
  if (n < 3) return { cuts: n === 2 ? [1, 1] : n === 1 ? [1, 1] : [0, 0], alerts: [] };
  const targets = [n / 3, (2 * n) / 3];
  const all = [];
  for (let i = 1; i < n; i++) {
    all.push({ index: i, gap: Math.abs(scored[i - 1].value - scored[i].value) });
  }
  const valid = all.filter(cut => cut.gap > margin);
  const inWindow = valid.filter(cut => targets.some(target => Math.abs(cut.index - target) <= windowSize));
  const choosePair = (candidates, prioritizeGap = false) => {
    let best = null;
    for (const first of candidates) for (const second of candidates) {
      if (first.index >= second.index) continue;
      const distance = Math.abs(first.index - targets[0]) + Math.abs(second.index - targets[1]);
      const gap = first.gap + second.gap;
      const safeCount = Number(first.gap > margin) + Number(second.gap > margin);
      const candidate = { cuts: [first.index, second.index], distance, gap, safeCount };
      if (!best || candidate.safeCount > best.safeCount ||
        (candidate.safeCount === best.safeCount && prioritizeGap && candidate.gap > best.gap) ||
        (candidate.safeCount === best.safeCount && (!prioritizeGap || candidate.gap === best.gap) && candidate.distance < best.distance) ||
        (candidate.safeCount === best.safeCount && candidate.distance === best.distance && candidate.gap > best.gap)) best = candidate;
    }
    return best;
  };

  let best = choosePair(inWindow, true);
  if (!best) best = choosePair(valid);
  if (best) {
    const alerts = [];
    if (best.cuts.some(index => Math.abs(scored[index - 1].value - scored[index].value) <= margin)) {
      alerts.push({ code: "borde_de_grupo", message: "Hay valores muy cercanos en un corte de grupo." });
    }
    const sizes = [best.cuts[0], best.cuts[1] - best.cuts[0], n - best.cuts[1]];
    if (Math.max(...sizes) - Math.min(...sizes) > Math.max(2, Math.ceil(n * 0.35))) {
      alerts.push({ code: "borde_de_grupo", message: "Se aceptó un desbalance controlado para no separar resultados con una brecha insuficiente." });
    }
    return { cuts: best.cuts, alerts };
  }

  // No safe gap exists: preserve compact clusters and disclose the forced boundary.
  const fallback = choosePair(all);
  const cuts = fallback?.cuts || [Math.max(1, Math.floor(n / 3)), Math.max(2, Math.floor((2 * n) / 3))];
  const close = cuts.filter(index => index > 0 && index < n)
    .filter(index => Math.abs(scored[index - 1].value - scored[index].value) <= margin)
    .map(index => {
      const gap = Math.abs(scored[index - 1].value - scored[index].value);
      return scored[index - 1].record.jugadora + " / " + scored[index].record.jugadora + ": " + gap.toFixed(3) + " s";
    });
  const alerts = [{ code: "cluster_compacto", message: "No existen dos brechas mayores a " + margin.toFixed(2) + " s dentro de los cortes posibles; se aplicó una división aproximada para conservar tres grupos." }];
  if (close.length) alerts.push({ code: "borde_de_grupo", message: "Corte(s) con empate o diferencia menor o igual al margen: " + close.join("; ") + "." });
  return { cuts, alerts };
}

export function classifyThreeGroups(records, criterion = "average", options = {}) {
  const margin = Math.max(0, Number(options.marginSeconds ?? DEFAULT_GROUP_MARGIN_SECONDS));
  const outlierDeviation = Math.max(0, Number(options.outlierDeviation ?? DEFAULT_OUTLIER_DEVIATION));
  const manualOverrides = new Map();
  const scored = records.map(record => {
    const analysis = analyzeRecord(record, criterion, { outlierDeviation });
    const existing = String(record?.grupoRendimiento || "");
    const manual = record?.grupoManual === true && ["1", "2", "3"].includes(existing);
    if (manual) manualOverrides.set(String(record.id), existing);
    return { record, ...analysis, manual };
  });
  const eligible = scored.filter(item => item.value !== null)
    .sort((a, b) => b.value - a.value || String(a.record.jugadora || "").localeCompare(String(b.record.jugadora || ""), "es"));
  const boundary = chooseCuts(eligible, margin, Math.max(2, Math.ceil(eligible.length * 0.2)));
  const groups = new Map();
  eligible.forEach((item, index) => {
    const automatic = index < boundary.cuts[0] ? "1" : index < boundary.cuts[1] ? "2" : "3";
    groups.set(String(item.record.id), item.manual ? manualOverrides.get(String(item.record.id)) : automatic);
    item.automaticGroup = automatic;
    item.group = groups.get(String(item.record.id));
  });
  scored.filter(item => item.value === null).forEach(item => {
    const existing = String(item.record.grupoRendimiento || "");
    if (item.manual && ["1", "2", "3"].includes(existing)) {
      groups.set(String(item.record.id), existing);
      item.group = existing;
    } else {
      groups.set(String(item.record.id), "");
      item.group = "";
    }
  });

  const alerts = [...boundary.alerts];
  const actualCounts = ["1", "2", "3"].map(group => [...groups.values()].filter(value => value === group).length);
  if (Math.max(...actualCounts) - Math.min(...actualCounts) > Math.max(2, Math.ceil(eligible.length * 0.35))) {
    alerts.push({ code: "desbalance_grupos", message: "La distribución final quedó desbalanceada (" + actualCounts.map((count, index) => "Grupo " + (index + 1) + ": " + count).join(", ") + "). Se conservó para respetar overrides manuales y/o brechas de rendimiento." });
  }
  const manualCount = scored.filter(item => item.manual).length;
  if (manualCount) alerts.push({ code: "asignaciones_manuales", message: manualCount + " asignación(es) manual(es) fueron respetadas y no se reemplazaron." });
  const outlierItems = scored.filter(item => item.outliers.length);
  if (outlierItems.length) {
    alerts.push({
      code: "outliers",
      message: outlierItems.map(item => {
        const values = item.outliers.map(value => value.toFixed(3) + " s").join(", ");
        return (item.record.jugadora || "Jugadora") + ": " + values + (item.outliersValidated ? " (validados por PF)" : " (excluidos del score automático)");
      }).join("; ")
    });
  }
  return {
    groups,
    scored,
    alerts,
    cuts: boundary.cuts,
    marginSeconds: margin,
    outlierDeviation,
    counts: actualCounts
  };
}

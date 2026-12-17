// 纯函数：指针特效档位解析与坐标格式化。无 DOM 依赖，可在 Node 下直接单测。

/** 特效档位；reduced 优先于 touch。 */
export const PROFILES = ['full', 'touch', 'reduced'];

/**
 * 特性表：`true` 才会启用对应图层。
 * 触屏默认只留静态光栅（S2 实验项「弱化聚光」默认关）；
 * 若要实验，只改这一处，并在 T4 记录证据。
 */
export const PROFILE_FEATURES = {
  full: { reveal: true, spotlight: true, crosshair: true, readout: true },
  touch: { reveal: false, spotlight: false, crosshair: false, readout: false },
  reduced: { reveal: false, spotlight: false, crosshair: false, readout: false },
};

/**
 * 解析档位：
 * - `prefers-reduced-motion: reduce` -> `reduced`（优先）
 * - 否则 `(hover: hover) and (pointer: fine)` -> `full`
 * - 其余（粗指针 / 无 hover）-> `touch`
 */
export function resolveProfile({ reducedMotion = false, hover = false, finePointer = false } = {}) {
  if (reducedMotion) return 'reduced';
  if (hover && finePointer) return 'full';
  return 'touch';
}

/** 取档位的特性表；未知档位按 touch 处理。 */
export function profileFeatures(profile) {
  return PROFILE_FEATURES[profile] ?? PROFILE_FEATURES.touch;
}

/** 该档位是否有任何图层需要指针坐标（决定是否挂 pointermove）。 */
export function needsPointer(profile) {
  const features = profileFeatures(profile);
  return features.reveal || features.spotlight || features.crosshair || features.readout;
}

/**
 * 坐标读数格式化：四舍五入到整数；负数与 NaN / Infinity 一律钳到 0；
 * 超过四位不截断（读数用等宽数字，靠 tabular-nums 防抖动）。
 */
export function formatCoordinate(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return String(Math.max(0, Math.round(n)));
}

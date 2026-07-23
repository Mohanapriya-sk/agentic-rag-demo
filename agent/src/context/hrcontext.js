// src/constants/hrOptions.js

export const getHrOptions = (data) => [
  {
    id: data.id,
    label: `Normal (${data.normal_range_min}–${data.normal_range_max} bpm)`,
    value: "Normal",
    min: data.normal_range_min,
    max: data.normal_range_max,
  },
  {
    id: data.id,
    label: `Low RHR (${data.low_rhr_min}–${data.low_rhr_max} bpm)`,
    value: "Low",
    min: data.low_rhr_min,
    max: data.low_rhr_max,
  },
  {
    id: data.id,
    label: `High RHR (${data.high_rhr_min}-${data.high_rhr_max} bpm)`,
    value: "High",
    min: data.high_rhr_min,
    max: data.high_rhr_max,
  },
];

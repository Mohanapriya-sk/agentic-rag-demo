import axios from 'axios';

import { BACKEND_API } from '../config';

/**
 * Fetch HR, BP, Step, and SpO2 ranges based on a given age.
 * Returns an object with all 4 types of ranges.
 */
export const fetchRangesByAge = async (age) => {
  if (!age) return {};

  try {
    const [hrRes, bpRes, stepRes, spo2Res] = await Promise.all([
      axios.get(`${BACKEND_API}/heart-rate-range/${age}`),
      axios.get(`${BACKEND_API}/bp-range/${age}`),
      axios.get(`${BACKEND_API}/step-range/${age}`),
      axios.get(`${BACKEND_API}/spo2-range`),
    ]);

    const hrData = hrRes.data;
    const bpData = bpRes.data;
    const stepData = stepRes.data;
    const spo2Data = spo2Res.data;

    const hrOptions = hrData
      ? [
          {
            id: hrData.id,
            label: `Normal (${hrData.normal_range_min}–${hrData.normal_range_max} bpm)`,
            value: "Normal",
          },
          {
            id: hrData.id,
            label: `Low RHR (${hrData.low_rhr_min}–${hrData.low_rhr_max} bpm)`,
            value: "Low",
          },
          {
            id: hrData.id,
            label: `High RHR (${hrData.high_rhr_min}-${hrData.high_rhr_max} bpm)`,
            value: "High",
          },
        ]
      : [];

    const bpOptions = bpData
      ? [
          { id: bpData.id, label: `Normal (${bpData.normal_sys_max}–${bpData.normal_dia_max})`, value: "Normal" },
          { id: bpData.id, label: `Elevated (${bpData.elevated_sys_max}–${bpData.elevated_dia_max})`, value: "Elevated" },
          { id: bpData.id, label: `Stage 1 (${bpData.stage1_sys_max}–${bpData.stage1_dia_max})`, value: "Stage 1" },
          { id: bpData.id, label: `Stage 2 (${bpData.stage2_sys_max}–${bpData.stage2_dia_max})`, value: "Stage 2" },
          { id: bpData.id, label: `Crisis (${bpData.crisis_sys_max}–${bpData.crisis_dia_max})`, value: "Crisis" },
        ]
      : [];

    const stepOptions = stepData
      ? [
          { id: stepData.id, label: `Sedentary (${stepData.sedentary_min}–${stepData.sedentary_max})`, value: "Sedentary" },
          { id: stepData.id, label: `Moderately (${stepData.active_min}–${stepData.active_max})`, value: "Moderately" },
          { id: stepData.id, label: `Highly Active (${stepData.highly_active} steps)`, value: "Highly Active" },
        ]
      : [];

    const spo2Options = spo2Data
      ? spo2Data.map((item) => ({
          id: item.id,
          label: `${item.status} (${item.spo2_min}–${item.spo2_max}%) [Typical: ${item.typical_min}–${item.typical_max}%]`,
          value: item.status,
        }))
      : [];

    return { hrOptions, bpOptions, stepOptions, spo2Options };
  } catch (error) {
    console.error("❌ Error fetching range data:", error);
    return { hrOptions: [], bpOptions: [], stepOptions: [], spo2Options: [] };
  }
};

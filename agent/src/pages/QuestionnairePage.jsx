import React, {
  useEffect,
  useState,
} from 'react';

import axios from 'axios';

import { BACKEND_API } from '../config';
import appLogo from '../media/app_logo.png';

// ─── Constants ───────────────────────────────────────────────────────────────

const BARRIERS = [
  { code: 'B_TIME',       label: "I don't have time" },
  { code: 'B_MOTIVATION', label: "I'm not always motivated" },
  { code: 'B_OVERWHELM',  label: 'I get distracted or overwhelmed' },
  { code: 'B_CONFUSION',  label: "I don't know what actually works" },
  { code: 'B_DOUBT',      label: "I doubt it will make a difference" },
];

const MOTIVATIONS = [
  { code: 'M_FEEL',     label: 'Feel better physically or emotionally' },
  { code: 'M_PREVENT',  label: 'Prevent illness and stay strong' },
  { code: 'M_RELATION', label: 'Be present for people I love' },
  { code: 'M_DATA',     label: 'Track progress / hit goals' },
  { code: 'M_SUPPORT',  label: 'Respond to encouragement' },
];

const STRESS_OPTIONS = [
  { code: 'S_WITHDRAW', label: 'Shut down or isolate' },
  { code: 'S_PUSH',     label: 'Keep pushing and ignore it' },
  { code: 'S_AVOID',    label: 'Distract with food / phone / media' },
  { code: 'S_REACTIVE', label: 'Reactive or edgy' },
  { code: 'S_SELFREG',  label: 'Try to calm myself' },
  { code: 'S_UNCLEAR',  label: 'Not sure' },
];

const TONE_OPTIONS = [
  { code: 'T_DIRECT', label: 'Direct and honest' },
  { code: 'T_SOFT',   label: 'Gentle' },
  { code: 'T_DATA',   label: 'Motivational with stats' },
  { code: 'T_ENERG',  label: 'Celebratory' },
];

const ROUTINE_OPTIONS = [
  { code: 'R_STRONG',  label: 'Love routines' },
  { code: 'R_MOD',     label: 'Structured but flexible' },
  { code: 'R_LOW',     label: 'Go with the flow' },
  { code: 'R_SUPPORT', label: 'Want structure but struggle' },
];

const SUPPORT_OPTIONS = [
  { code: 'SUP_SHORT',   label: 'Short reminders' },
  { code: 'SUP_DEEP',    label: 'Deep coaching' },
  { code: 'SUP_DATA',    label: 'Tracking stats' },
  { code: 'SUP_POS',     label: 'Celebrate wins' },
  { code: 'SUP_RECOVER', label: 'Encouragement when off track' },
];

const PERSONALITY_ITEMS = [
  { key: 'p_c1', label: 'I am dependable and follow through on responsibilities.',   trait: 'Conscientiousness', reverse: false },
  { key: 'p_c2', label: 'I pay attention to details and stay organized.',             trait: 'Conscientiousness', reverse: false },
  { key: 'p_c3', label: 'I sometimes leave tasks unfinished.',                        trait: 'Conscientiousness', reverse: true  },
  { key: 'p_n1', label: 'I often feel tense or worried.',                             trait: 'Neuroticism',       reverse: false },
  { key: 'p_n2', label: 'I react strongly to stress.',                                trait: 'Neuroticism',       reverse: false },
  { key: 'p_n3', label: 'I stay calm under pressure.',                                trait: 'Neuroticism',       reverse: true  },
  { key: 'p_a1', label: 'I am considerate and sympathetic toward others.',            trait: 'Agreeableness',     reverse: false },
  { key: 'p_a2', label: 'I can be critical or harsh with people.',                    trait: 'Agreeableness',     reverse: true  },
  { key: 'p_e1', label: 'I am outgoing and energized by social interaction.',         trait: 'Extraversion',      reverse: false },
  { key: 'p_e2', label: 'I prefer quiet time alone.',                                 trait: 'Extraversion',      reverse: true  },
  { key: 'p_o1', label: 'I enjoy exploring new ideas or experiences.',                trait: 'Openness',          reverse: false },
  { key: 'p_o2', label: 'I prefer familiar routines and approaches.',                 trait: 'Openness',          reverse: true  },
];

const LIKERT_LABELS = ['', 'Strongly Disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly Agree'];

const DOSAGE_FORM_OPTIONS = ['tablet', 'capsule', 'softgel', 'liquid', 'injection', 'patch', 'other'];
const FREQUENCY_OPTIONS   = ['daily', 'twice daily', 'three times daily', 'weekly', 'as needed'];
const DAY_OPTIONS         = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const MEDICATION_EMPTY = {
  name: '', purpose: '', dosage_amount: '', dosage_form: 'tablet',
  frequency: 'daily', times: '', day_of_week: '', instructions: '',
  start_date: '', prescribing_clinician: '',
};

const EMPTY_FORM = {
  barriers: [],
  motivation_code: '',
  personal_goal_text: '',
  stress_code: '',
  tone_code: '',
  routine_code: '',
  support_code: '',
  medications: [],
  p_c1: '', p_c2: '', p_c3: '',
  p_n1: '', p_n2: '', p_n3: '',
  p_a1: '', p_a2: '',
  p_e1: '', p_e2: '',
  p_o1: '', p_o2: '',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function classifyTrait3(score) {
  if (score <= 6)  return 'LOW';
  if (score <= 11) return 'MODERATE';
  return 'HIGH';
}

function classifyTrait2(score) {
  if (score <= 4)  return 'LOW';
  if (score <= 7)  return 'MODERATE';
  return 'HIGH';
}

function computeLevels(f) {
  const n = (v) => parseInt(v) || 0;
  const levels = {};
  if (f.p_c1 && f.p_c2 && f.p_c3)
    levels.C = classifyTrait3(n(f.p_c1) + n(f.p_c2) + (6 - n(f.p_c3)));
  if (f.p_n1 && f.p_n2 && f.p_n3)
    levels.N = classifyTrait3(n(f.p_n1) + n(f.p_n2) + (6 - n(f.p_n3)));
  if (f.p_a1 && f.p_a2)
    levels.A = classifyTrait2(n(f.p_a1) + (6 - n(f.p_a2)));
  if (f.p_e1 && f.p_e2)
    levels.E = classifyTrait2(n(f.p_e1) + (6 - n(f.p_e2)));
  if (f.p_o1 && f.p_o2)
    levels.O = classifyTrait2(n(f.p_o1) + (6 - n(f.p_o2)));
  return levels;
}

function levelBadge(level) {
  const colors = { HIGH: '#15803d', MODERATE: '#b45309', LOW: '#b91c1c' };
  if (!level) return null;
  return (
    <span style={{
      display: 'inline-block', padding: '2px 10px', borderRadius: 12,
      fontSize: 11, fontWeight: 700, letterSpacing: 1,
      background: colors[level] + '18', color: colors[level], border: `1px solid ${colors[level]}55`,
    }}>
      {level}
    </span>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionCard({ number, title, children, display='block' }) {
  return (
    <div style={{
      background: '#fff', borderRadius: 10, boxShadow: '0 1px 6px rgba(0,0,0,0.08)',
      padding: '24px 28px', marginBottom: 20, display: display
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
        <div style={{
          width: 30, height: 30, borderRadius: '50%', background: '#0d89b8',
          color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontWeight: 700, fontSize: 14, flexShrink: 0,
        }}>
          {number}
        </div>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1e293b' }}>{title}</h3>
      </div>
      {children}
    </div>
  );
}

function RadioGroup({ options, value, onChange, name }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {options.map(opt => (
        <label key={opt.code} style={{
          display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
          padding: '10px 14px', borderRadius: 8,
          background: value === opt.code ? '#e0f4fb' : '#f8fafc',
          border: value === opt.code ? '1.5px solid #0d89b8' : '1.5px solid #e2e8f0',
          transition: 'all 0.15s',
        }}>
          <input
            type="radio" name={name} value={opt.code}
            checked={value === opt.code} onChange={() => onChange(opt.code)}
            style={{ accentColor: '#0d89b8', width: 16, height: 16 }}
          />
          <span style={{ fontSize: 14, color: '#334155' }}>{opt.label}</span>
        </label>
      ))}
    </div>
  );
}

function CheckboxGroup({ options, values, onChange }) {
  const toggle = (code) => {
    if (values.includes(code)) onChange(values.filter(c => c !== code));
    else onChange([...values, code]);
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {options.map(opt => (
        <label key={opt.code} style={{
          display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
          padding: '10px 14px', borderRadius: 8,
          background: values.includes(opt.code) ? '#e0f4fb' : '#f8fafc',
          border: values.includes(opt.code) ? '1.5px solid #0d89b8' : '1.5px solid #e2e8f0',
          transition: 'all 0.15s',
        }}>
          <input
            type="checkbox" checked={values.includes(opt.code)}
            onChange={() => toggle(opt.code)}
            style={{ accentColor: '#0d89b8', width: 16, height: 16 }}
          />
          <span style={{ fontSize: 14, color: '#334155' }}>{opt.label}</span>
        </label>
      ))}
    </div>
  );
}

function LikertRow({ item, value, onChange }) {
  const trait = item.trait;
  const traitColors = {
    Conscientiousness: '#7c3aed', Neuroticism: '#b91c1c',
    Agreeableness: '#0891b2', Extraversion: '#d97706', Openness: '#16a34a',
  };
  return (
    <div style={{
      background: '#f8fafc', borderRadius: 8, padding: '14px 16px', marginBottom: 10,
      border: '1px solid #e2e8f0',
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 10 }}>
        <span style={{
          fontSize: 10, fontWeight: 700, letterSpacing: 0.5,
          color: traitColors[trait], background: traitColors[trait] + '14',
          border: `1px solid ${traitColors[trait]}44`, borderRadius: 4,
          padding: '1px 6px', whiteSpace: 'nowrap', marginTop: 2,
        }}>
          {trait}{item.reverse ? ' ®' : ''}
        </span>
        <span style={{ fontSize: 14, color: '#1e293b', lineHeight: 1.5 }}>{item.label}</span>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {[1, 2, 3, 4, 5].map(n => (
          <label key={n} style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
            cursor: 'pointer', flex: 1, minWidth: 52,
          }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%',
              background: parseInt(value) === n ? '#0d89b8' : '#fff',
              border: parseInt(value) === n ? '2px solid #0d89b8' : '2px solid #cbd5e1',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 700, fontSize: 14,
              color: parseInt(value) === n ? '#fff' : '#64748b',
              transition: 'all 0.15s', cursor: 'pointer',
            }}
              onClick={() => onChange(n)}
            >
              {n}
            </div>
            <span style={{ fontSize: 10, color: '#94a3b8', textAlign: 'center', lineHeight: 1.2 }}>
              {LIKERT_LABELS[n]}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

function MedicationCard({ med, index, onChange, onRemove }) {
  const fieldStyle = {
    width: '100%', padding: '9px 12px', borderRadius: 7, fontSize: 13,
    border: '1.5px solid #e2e8f0', color: '#1e293b', background: '#fff',
    outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit',
  };
  const labelStyle = { display: 'block', fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 4 };
  const colStyle   = { flex: 1, minWidth: 140 };

  const set = (key, val) => onChange(index, { ...med, [key]: val });

  return (
    <div style={{
      background: '#f8fafc', borderRadius: 10, padding: '18px 20px', marginBottom: 14,
      border: '1.5px solid #e2e8f0', position: 'relative',
    }}>
      {/* Card header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <span style={{ fontWeight: 700, fontSize: 13, color: '#0d89b8' }}>
          Medication {index + 1}
        </span>
        <button
          type="button" onClick={() => onRemove(index)}
          style={{
            background: '#fef2f2', border: '1px solid #fca5a5', color: '#b91c1c',
            borderRadius: 6, padding: '4px 12px', fontSize: 12, fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Remove
        </button>
      </div>

      {/* Row 1: Name + Purpose */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ ...colStyle, flex: 2 }}>
          <label style={labelStyle}>Medication Name *</label>
          <input
            type="text" value={med.name} onChange={e => set('name', e.target.value)}
            placeholder="e.g. Lisinopril" style={fieldStyle}
          />
        </div>
        <div style={colStyle}>
          <label style={labelStyle}>Purpose</label>
          <input
            type="text" value={med.purpose} onChange={e => set('purpose', e.target.value)}
            placeholder="e.g. Blood pressure control" style={fieldStyle}
          />
        </div>
      </div>

      {/* Row 2: Dosage amount + form */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={colStyle}>
          <label style={labelStyle}>Dosage Amount</label>
          <input
            type="text" value={med.dosage_amount} onChange={e => set('dosage_amount', e.target.value)}
            placeholder="e.g. 10 mg" style={fieldStyle}
          />
        </div>
        <div style={colStyle}>
          <label style={labelStyle}>Form</label>
          <select value={med.dosage_form} onChange={e => set('dosage_form', e.target.value)} style={fieldStyle}>
            {DOSAGE_FORM_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        <div style={colStyle}>
          <label style={labelStyle}>Frequency</label>
          <select value={med.frequency} onChange={e => set('frequency', e.target.value)} style={fieldStyle}>
            {FREQUENCY_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        {med.frequency === 'weekly' ? (
          <div style={colStyle}>
            <label style={labelStyle}>Day of Week</label>
            <select value={med.day_of_week} onChange={e => set('day_of_week', e.target.value)} style={fieldStyle}>
              <option value="">— Select —</option>
              {DAY_OPTIONS.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        ) : (
          <div style={colStyle}>
            <label style={labelStyle}>Time(s)</label>
            <input
              type="text" value={med.times} onChange={e => set('times', e.target.value)}
              placeholder="e.g. 08:00 or 08:00, 20:00" style={fieldStyle}
            />
          </div>
        )}
      </div>

      {/* Row 3: Instructions + Start Date + Prescribing clinician */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ ...colStyle, flex: 2 }}>
          <label style={labelStyle}>Instructions</label>
          <input
            type="text" value={med.instructions} onChange={e => set('instructions', e.target.value)}
            placeholder="e.g. Take with water. Monitor blood pressure regularly." style={fieldStyle}
          />
        </div>
        <div style={colStyle}>
          <label style={labelStyle}>Start Date</label>
          <input
            type="date" value={med.start_date} onChange={e => set('start_date', e.target.value)}
            style={fieldStyle}
          />
        </div>
        <div style={colStyle}>
          <label style={labelStyle}>Prescribing Clinician</label>
          <input
            type="text" value={med.prescribing_clinician} onChange={e => set('prescribing_clinician', e.target.value)}
            placeholder="e.g. Dr. Smith" style={fieldStyle}
          />
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function QuestionnairePage() {
  const [agents, setAgents]           = useState([]);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [form, setForm]               = useState(EMPTY_FORM);
  const [existing, setExisting]       = useState(false);
  const [loading, setLoading]         = useState(false);
  const [agentLoading, setAgentLoading] = useState(false);
  const [submitMsg, setSubmitMsg]     = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [validationErrors, setValidationErrors] = useState([]);

  // Fetch agent list on mount
  useEffect(() => {
    axios.get(`${BACKEND_API}/public/questionnaire/agents`)
      .then(res => setAgents(res.data))
      .catch(() => {});
  }, []);

  // When agent selected — check for existing response
  const handleAgentChange = (e) => {
    const identifier = e.target.value;
    const agent = agents.find(a => a.identifier === identifier) || null;
    setSelectedAgent(agent);
    setForm(EMPTY_FORM);
    setExisting(false);
    setSubmitMsg(null);
    setDeleteConfirm(false);
    if (!identifier) return;

    setAgentLoading(true);
    axios.get(`${BACKEND_API}/public/questionnaire/${encodeURIComponent(identifier)}`)
      .then(res => {
        const d = res.data;
        let loadedMedications = [];
        if (d.medications_json) {
          try { loadedMedications = JSON.parse(d.medications_json); } catch (_) {}
        }
        setForm({
          barriers: d.barriers ? d.barriers.split(',') : [],
          motivation_code:    d.motivation_code    || '',
          personal_goal_text: d.personal_goal_text || '',
          stress_code:        d.stress_code        || '',
          tone_code:          d.tone_code          || '',
          routine_code:       d.routine_code       || '',
          support_code:       d.support_code       || '',
          medications:        loadedMedications,
          p_c1: d.p_c1 ?? '', p_c2: d.p_c2 ?? '', p_c3: d.p_c3 ?? '',
          p_n1: d.p_n1 ?? '', p_n2: d.p_n2 ?? '', p_n3: d.p_n3 ?? '',
          p_a1: d.p_a1 ?? '', p_a2: d.p_a2 ?? '',
          p_e1: d.p_e1 ?? '', p_e2: d.p_e2 ?? '',
          p_o1: d.p_o1 ?? '', p_o2: d.p_o2 ?? '',
        });
        setExisting(true);
      })
      .catch(err => {
        // 404 = no questionnaire yet; any other error (CORS, 500, network) = treat as new
        setExisting(false);
        if (err.response?.status && err.response.status !== 404) {
          console.warn('Questionnaire load error:', err.response.status, err.message);
        }
      })
      .finally(() => setAgentLoading(false));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedAgent) return;

    // Validate all required fields
    const errors = [];
    if (form.barriers.length === 0) errors.push('Section 1: Select at least one barrier.');
    if (!form.motivation_code) errors.push('Section 2: Select your motivation.');
    if (!form.personal_goal_text.trim()) errors.push('Section 3: Enter your personal health goal.');
    if (!form.stress_code) errors.push('Section 4: Select your stress response.');
    if (!form.tone_code) errors.push('Section 5: Select your preferred nudge tone.');
    if (!form.routine_code) errors.push('Section 6: Select your routine style.');
    if (!form.support_code) errors.push('Section 7: Select your support preference.');
    const missingPersonality = PERSONALITY_ITEMS.filter(i => form[i.key] === '');
    if (missingPersonality.length > 0) errors.push(`Section 9: Answer all ${missingPersonality.length} remaining personality question(s).`);

    if (errors.length > 0) {
      setValidationErrors(errors);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setValidationErrors([]);
    setLoading(true);
    setSubmitMsg(null);
    try {
      const payload = {
        agent_identifier:   selectedAgent.identifier,
        agent_source:       selectedAgent.source,
        agent_db_id:        selectedAgent.db_id,
        barriers:           form.barriers.length ? form.barriers.join(',') : null,
        motivation_code:    form.motivation_code    || null,
        personal_goal_text: form.personal_goal_text || null,
        stress_code:        form.stress_code        || null,
        tone_code:          form.tone_code          || null,
        routine_code:       form.routine_code       || null,
        support_code:       form.support_code       || null,
        medications_json:   form.medications.length ? JSON.stringify(form.medications) : null,
        p_c1: form.p_c1 !== '' ? parseInt(form.p_c1) : null,
        p_c2: form.p_c2 !== '' ? parseInt(form.p_c2) : null,
        p_c3: form.p_c3 !== '' ? parseInt(form.p_c3) : null,
        p_n1: form.p_n1 !== '' ? parseInt(form.p_n1) : null,
        p_n2: form.p_n2 !== '' ? parseInt(form.p_n2) : null,
        p_n3: form.p_n3 !== '' ? parseInt(form.p_n3) : null,
        p_a1: form.p_a1 !== '' ? parseInt(form.p_a1) : null,
        p_a2: form.p_a2 !== '' ? parseInt(form.p_a2) : null,
        p_e1: form.p_e1 !== '' ? parseInt(form.p_e1) : null,
        p_e2: form.p_e2 !== '' ? parseInt(form.p_e2) : null,
        p_o1: form.p_o1 !== '' ? parseInt(form.p_o1) : null,
        p_o2: form.p_o2 !== '' ? parseInt(form.p_o2) : null,
      };
      await axios.post(`${BACKEND_API}/public/questionnaire`, payload);
      setExisting(true);
      setSubmitMsg({ type: 'success', text: 'Questionnaire saved successfully.' });
    } catch (err) {
      const detail = err.response?.data?.detail;
      const errorText = typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail.map(e => e.msg || JSON.stringify(e)).join('; ')
          : 'Failed to save. Please try again.';
      setSubmitMsg({ type: 'error', text: errorText });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedAgent) return;
    setLoading(true);
    try {
      await axios.delete(`${BACKEND_API}/public/questionnaire/${encodeURIComponent(selectedAgent.identifier)}`);
      setForm(EMPTY_FORM);
      setExisting(false);
      setDeleteConfirm(false);
      setSubmitMsg({ type: 'success', text: 'Questionnaire deleted.' });
    } catch (err) {
      setSubmitMsg({ type: 'error', text: 'Failed to delete.' });
    } finally {
      setLoading(false);
    }
  };

  const handleMedChange = (index, updated) => {
    setForm(f => {
      const meds = [...f.medications];
      meds[index] = updated;
      return { ...f, medications: meds };
    });
  };

  const handleMedRemove = (index) => {
    setForm(f => ({ ...f, medications: f.medications.filter((_, i) => i !== index) }));
  };

  const handleMedAdd = () => {
    setForm(f => ({ ...f, medications: [...f.medications, { ...MEDICATION_EMPTY }] }));
  };

  const levels = computeLevels(form);
  const hasAllPersonality = PERSONALITY_ITEMS.every(i => form[i.key] !== '');

  return (
    <div style={{ minHeight: '100vh', background: '#f1f5f9', fontFamily: "'Segoe UI', sans-serif" }}>
      {/* Header */}
      <div style={{
        background: 'linear-gradient(135deg, #0d89b8 0%, #0a6a8f 100%)',
        padding: '20px 32px', color: '#fff',
        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
      }}>
        <div style={{ maxWidth: 860, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 52, height: 52, borderRadius: '50%',
              background: '#fff',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 2px 8px rgba(0,0,0,0.15)', flexShrink: 0,
            }}>
              <img src={appLogo} alt="HealthNudge Logo" style={{ width: 38, height: 38, objectFit: 'contain' }} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: -0.3 }}>
                HealthNudge
              </h1>
              <p style={{ margin: 0, fontSize: 13, opacity: 0.85 }}>
                User Onboarding Questionnaire
              </p>
            </div>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 860, margin: '0 auto', padding: '28px 16px 48px' }}>

        {/* Agent Selector */}
        <div style={{
          background: '#fff', borderRadius: 10, padding: '22px 28px', marginBottom: 24,
          boxShadow: '0 1px 6px rgba(0,0,0,0.08)',
        }}>
          <label style={{ display: 'block', fontWeight: 700, fontSize: 14, color: '#374151', marginBottom: 8 }}>
            Select Agent
          </label>
          <select
            value={selectedAgent?.identifier || ''}
            onChange={handleAgentChange}
            style={{
              width: '100%', padding: '11px 14px', borderRadius: 8,
              border: '1.5px solid #d1d5db', fontSize: 14, color: '#1e293b',
              background: '#f9fafb', outline: 'none', cursor: 'pointer',
            }}
          >
            <option value="">— Select an agent to begin —</option>
            {agents.map(a => (
              <option key={a.identifier} value={a.identifier}>{a.label}</option>
            ))}
          </select>

          {agentLoading && (
            <div style={{ marginTop: 10, color: '#0d89b8', fontSize: 13 }}>Loading existing responses...</div>
          )}

          {selectedAgent && !agentLoading && (
            <div style={{
              marginTop: 12, display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 14px', borderRadius: 8,
              background: existing ? '#f0fdf4' : '#eff6ff',
              border: existing ? '1px solid #bbf7d0' : '1px solid #bfdbfe',
            }}>
              <span style={{ fontSize: 16 }}>{existing ? '✓' : 'ℹ'}</span>
              <span style={{ fontSize: 13, color: existing ? '#15803d' : '#1d4ed8', fontWeight: 500 }}>
                {existing
                  ? 'Existing response found — you can review, update, or delete it below.'
                  : 'No response on file — fill in the form below to save a new entry.'}
              </span>
            </div>
          )}
        </div>

        {/* Validation errors */}
        {validationErrors.length > 0 && (
          <div style={{
            padding: '14px 18px', borderRadius: 8, marginBottom: 20,
            background: '#fef2f2', border: '1.5px solid #fca5a5',
            color: '#b91c1c',
          }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>Please complete all required fields:</div>
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {validationErrors.map((err, i) => (
                <li key={i} style={{ fontSize: 13, marginBottom: 4 }}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Form */}
        {selectedAgent && !agentLoading && (
          <form onSubmit={handleSubmit}>

            {/* Q1 */}
            <SectionCard number={1} title="What is your biggest barrier to making healthy changes?">
              <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
                Select all that apply.
              </p>
              <CheckboxGroup
                options={BARRIERS}
                values={form.barriers}
                onChange={v => setForm(f => ({ ...f, barriers: v }))}
              />
            </SectionCard>

            {/* Q2 */}
            <SectionCard number={2} title="What motivates you most?">
              <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
                Select one that applies.
              </p>
              <RadioGroup
                options={MOTIVATIONS} name="motivation"
                value={form.motivation_code}
                onChange={v => setForm(f => ({ ...f, motivation_code: v }))}
              />
            </SectionCard>

            {/* Q3 */}
            <SectionCard number={3} title="What is your personal primary health goal?">
              <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
                State in one or two sentences. Example: "Play with my grandkids without getting winded."
              </p>
              <textarea
                value={form.personal_goal_text}
                onChange={e => setForm(f => ({ ...f, personal_goal_text: e.target.value }))}
                maxLength={500}
                rows={3}
                placeholder="Describe your personal health goal..."
                style={{
                  width: '100%', padding: '10px 14px', borderRadius: 8, fontSize: 14,
                  border: '1.5px solid #d1d5db', resize: 'vertical', color: '#1e293b',
                  fontFamily: 'inherit', boxSizing: 'border-box', outline: 'none',
                }}
              />
              <div style={{ textAlign: 'right', fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                {form.personal_goal_text.length}/500
              </div>
            </SectionCard>

            {/* Q4 */}
            <SectionCard number={4} title="How do you typically react to stress?">
              <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
                Select one that best describes you.
              </p>
              <RadioGroup
                options={STRESS_OPTIONS} name="stress"
                value={form.stress_code}
                onChange={v => setForm(f => ({ ...f, stress_code: v }))}
              />
            </SectionCard>

            {/* Q5 */}
            <SectionCard number={5} title="What tone do you prefer in your nudges?">
              <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
                Select one that applies.
              </p>
              <RadioGroup
                options={TONE_OPTIONS} name="tone"
                value={form.tone_code}
                onChange={v => setForm(f => ({ ...f, tone_code: v }))}
              />
            </SectionCard>

            {/* Q6 */}
            <SectionCard number={6} title="How would you describe your daily routine style?">
              <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
                Select one that applies.
              </p>
              <RadioGroup
                options={ROUTINE_OPTIONS} name="routine"
                value={form.routine_code}
                onChange={v => setForm(f => ({ ...f, routine_code: v }))}
              />
            </SectionCard>

            {/* Q7 */}
            <SectionCard number={7} title="How do you want your nudges to be delivered?">
              <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
                Select one that applies.
              </p>
              <RadioGroup
                options={SUPPORT_OPTIONS} name="support"
                value={form.support_code}
                onChange={v => setForm(f => ({ ...f, support_code: v }))}
              />
            </SectionCard>

            {/* Q8 — Medications */}
            <SectionCard number={8} title="Current Medications">
              <p style={{ margin: '0 0 14px', fontSize: 13, color: '#64748b' }}>
                Add any medications you are currently taking. This information is used to provide
                context-aware wellness guidance only — not medical advice.
              </p>

              {form.medications.map((med, i) => (
                <MedicationCard
                  key={i} med={med} index={i}
                  onChange={handleMedChange}
                  onRemove={handleMedRemove}
                />
              ))}

              <button
                type="button"
                onClick={handleMedAdd}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '10px 20px', borderRadius: 8, cursor: 'pointer',
                  border: '1.5px dashed #0d89b8', background: '#f0f9ff',
                  color: '#0d89b8', fontWeight: 600, fontSize: 13,
                  width: '100%', justifyContent: 'center',
                  transition: 'background 0.15s',
                }}
              >
                <span style={{ fontSize: 18, lineHeight: 1 }}>+</span>
                Add Medication
              </button>
            </SectionCard>

            {/* Q9 */}
            <SectionCard number={9} title="Personality Trait Survey (12 Items)">
              <p style={{ margin: '0 0 6px', fontSize: 13, color: '#64748b' }}>
                Rate how well each statement describes you.
              </p>
              <div style={{
                display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap',
                padding: '10px 14px', background: '#f8fafc', borderRadius: 8,
                border: '1px solid #e2e8f0', fontSize: 12, color: '#64748b',
              }}>
                {[1,2,3,4,5].map(n => (
                  <span key={n}><strong>{n}</strong> = {LIKERT_LABELS[n]}</span>
                ))}
              </div>
              {PERSONALITY_ITEMS.map(item => (
                <LikertRow
                  key={item.key} item={item}
                  value={form[item.key]}
                  onChange={v => setForm(f => ({ ...f, [item.key]: v }))}
                />
              ))}

              {/* Live personality preview */}
              {hasAllPersonality && (
                <div style={{
                  marginTop: 16, padding: '14px 18px', borderRadius: 8,
                  background: '#f0fdf4', border: '1px solid #bbf7d0',
                }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#15803d', marginBottom: 10 }}>
                    Computed Personality Profile
                  </div>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    {[
                      { label: 'Conscientiousness', key: 'C' },
                      { label: 'Neuroticism',        key: 'N' },
                      { label: 'Agreeableness',      key: 'A' },
                      { label: 'Extraversion',       key: 'E' },
                      { label: 'Openness',           key: 'O' },
                    ].map(t => (
                      <div key={t.key} style={{
                        display: 'flex', alignItems: 'center', gap: 6,
                        background: '#fff', borderRadius: 8, padding: '6px 12px',
                        border: '1px solid #d1fae5', fontSize: 13,
                      }}>
                        <span style={{ fontWeight: 600, color: '#374151' }}>{t.label}:</span>
                        {levelBadge(levels[t.key])}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </SectionCard>

            {/* Status Message */}
            {submitMsg && (
              <div style={{
                padding: '12px 18px', borderRadius: 8, marginBottom: 16,
                background: submitMsg.type === 'success' ? '#f0fdf4' : '#fef2f2',
                border: submitMsg.type === 'success' ? '1px solid #bbf7d0' : '1px solid #fecaca',
                color: submitMsg.type === 'success' ? '#15803d' : '#b91c1c',
                fontWeight: 500, fontSize: 14,
              }}>
                {submitMsg.text}
              </div>
            )}

            {/* Action Buttons */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
              {/* Left: Delete */}
              <div>
                {existing && !deleteConfirm && (
                  <button
                    type="button"
                    onClick={() => setDeleteConfirm(true)}
                    style={{
                      padding: '12px 32px', borderRadius: 8, border: '1.5px solid #fca5a5',
                      background: '#fff', color: '#b91c1c', fontWeight: 600, fontSize: 14, cursor: 'pointer',
                    }}
                  >
                    Delete Response
                  </button>
                )}
                {deleteConfirm && (
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '10px 16px', borderRadius: 8,
                    background: '#fef2f2', border: '1px solid #fecaca',
                  }}>
                    <span style={{ fontSize: 13, color: '#b91c1c', fontWeight: 500 }}>
                      Are you sure? This cannot be undone.
                    </span>
                    <button
                      type="button" onClick={handleDelete} disabled={loading}
                      style={{
                        padding: '6px 18px', borderRadius: 6, border: 'none',
                        background: '#b91c1c', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
                      }}
                    >
                      Yes, Delete
                    </button>
                    <button
                      type="button" onClick={() => setDeleteConfirm(false)}
                      style={{
                        padding: '6px 18px', borderRadius: 6, border: '1.5px solid #d1d5db',
                        background: '#fff', color: '#374151', fontWeight: 600, fontSize: 13, cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              {/* Right: Save / Update */}
              <button
                type="submit"
                disabled={loading}
                style={{
                  padding: '13px 48px', borderRadius: 10, border: 'none',
                  background: loading ? '#94a3b8' : 'linear-gradient(135deg, #0d89b8 0%, #0a6a8f 100%)',
                  color: '#fff', fontWeight: 700, fontSize: 15, cursor: loading ? 'not-allowed' : 'pointer',
                  transition: 'opacity 0.15s', boxShadow: '0 3px 10px rgba(13,137,184,0.35)',
                  letterSpacing: 0.3,
                }}
              >
                {loading ? 'Saving...' : existing ? 'Update Response' : 'Save Response'}
              </button>
            </div>

          </form>
        )}

        {/* Empty state */}
        {!selectedAgent && (
          <div style={{
            textAlign: 'center', padding: '60px 20px',
            background: '#fff', borderRadius: 10, boxShadow: '0 1px 6px rgba(0,0,0,0.08)',
          }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>👤</div>
            <h3 style={{ margin: '0 0 8px', color: '#374151' }}>Select an Agent to Begin</h3>
            <p style={{ margin: 0, color: '#94a3b8', fontSize: 14 }}>
              Choose an agent from the dropdown above to view or enter onboarding questionnaire responses.
            </p>
          </div>
        )}

      </div>
    </div>
  );
}

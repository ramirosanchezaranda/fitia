import { useState } from 'react'
import { ArrowRight, Waves } from 'lucide-react'
import type { Profile } from './FitiaApp'
import type { WeightEntry } from './health-types'

const today = () => new Date().toLocaleDateString('en-CA')

/** First visit: each person enters their own details. Nothing is preloaded. */
export function Setup({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({ age: '', height: '', weight: '', goal: '', sex: 'Mujer', activityLevel: 'Baja', avoid: '' })
  const [error, setError] = useState('')
  const set = (field: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm(current => ({ ...current, [field]: event.target.value }))

  const start = (event: { preventDefault: () => void }) => {
    event.preventDefault()
    const [age, height, weight, goal] = [form.age, form.height, form.weight, form.goal].map(value => Number(value.replace(',', '.')))
    // Below this a goal is underweight for the person's height, and the app shouldn't help reach it.
    if (goal / (height / 100) ** 2 < 18.5) {
      setError('Ese objetivo queda por debajo de un peso saludable para tu altura. Elegí otro o consultalo con un profesional.')
      return
    }
    const avoid = form.avoid.split(',').map(item => item.trim()).filter(Boolean)
    const profile: Profile = { age, sex: form.sex, height, startWeight: weight, goalWeight: goal, avoid, activityLevel: form.activityLevel }
    const first: WeightEntry = { id: 'inicio', date: today(), kg: weight, note: 'Peso inicial' }
    localStorage.setItem('fitia.weights.v2', JSON.stringify([first]))
    localStorage.setItem('fitia.profile.v2', JSON.stringify(profile))
    onDone()
  }

  return (
    <main className="fitia-v2 fitia-setup">
      <form className="fitia-card form-card" onSubmit={start}>
        <div className="brand"><div className="brand-mark"><Waves size={21} /></div><span>fitia<span className="brand-dot">.</span></span></div>
        <h1>Empecemos por vos</h1>
        <p>Estos datos sirven para estimar tus calorías. Se guardan en este dispositivo; si después usás la IA, viajan con cada consulta.</p>
        <div className="mini-fields">
          <label>Edad<input required type="number" min="18" max="100" value={form.age} onChange={set('age')} /></label>
          <label>Altura (cm)<input required type="number" min="120" max="230" value={form.height} onChange={set('height')} /></label>
          <label>Peso actual (kg)<input required type="number" min="35" max="300" step="0.1" value={form.weight} onChange={set('weight')} /></label>
          <label>Objetivo (kg)<input required type="number" min="35" max="300" step="0.1" value={form.goal} onChange={set('goal')} /></label>
          <label>Sexo usado para la fórmula<select value={form.sex} onChange={set('sex')}><option>Mujer</option><option>Hombre</option></select></label>
          <label>Actividad habitual<select value={form.activityLevel} onChange={set('activityLevel')}>
            <option value="Baja">Sedentaria / baja</option>
            <option value="Ligera">Ligera · 1–3 días por semana</option>
            <option value="Moderada">Moderada · 3–5 días por semana</option>
            <option value="Alta">Alta · 6–7 días por semana</option>
          </select></label>
        </div>
        <label className="full-label">Alimentos que evitás (separados por coma)<input value={form.avoid} onChange={set('avoid')} placeholder="Ej.: maní, pescado" /></label>
        {error && <p role="alert" className="setup-error">{error}</p>}
        <button className="primary-action full-width" type="submit">Empezar <ArrowRight size={16} /></button>
      </form>
    </main>
  )
}

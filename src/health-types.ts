export type HealthTab = 'Inicio' | 'Comidas' | 'Asesor' | 'Actividad' | 'Bienestar' | 'Evolución'
export type WeightEntry = { id: string; date: string; kg: number; note?: string }
export type ActivityEntry = { id: string; date: string; time: string; type: string; minutes: number; intensity: string; caloriesBurned?: number; note?: string }
export type MoodEntry = { id: string; date: string; time: string; emotion: string; hunger: string; reason: string; after: string; note?: string }
export type FoodItem = { id: string; name: string; amount: string; calories: number | null; protein: number | null; carbs: number | null; fat: number | null }
export type FoodEntry = { id: string; date: string; time: string; title: string; description: string; calories: number | null; protein: number | null; carbs: number | null; fat: number | null; portion: string; confidence: string; source: string; emotion: string; hunger: string; breakdown?: string[]; items?: FoodItem[]; notes?: string; calorieRange?: { min: number; max: number } }

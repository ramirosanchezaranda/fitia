import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Activity, ArrowRight, Bell, Camera, Check, ChevronDown, ChevronRight, Eye, EyeOff, Flame, Home, MessageCircle, Mic, Plus, Settings2, Sparkles, Utensils, Waves, X } from 'lucide-react'

type Tab = 'Inicio' | 'Comidas' | 'IA' | 'Perfil'
type Meal = { id:number; name:string; detail:string; kcal:number; time:string }
const initialMeals: Meal[] = []

// Convierte tablas Markdown en listas legibles para pantallas pequeñas.
const markdownTablesToLists = (content:string) => {
  const lines=content.split('\n')
  const output:string[]=[]
  const isDivider=(line:string)=>/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line)
  const cells=(line:string)=>line.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(cell=>cell.trim())
  for(let i=0;i<lines.length;i++){
    if(i+1<lines.length && lines[i].includes('|') && isDivider(lines[i+1])){
      const headers=cells(lines[i]); i+=2; let count=0
      while(i<lines.length && lines[i].includes('|') && lines[i].trim()){
        const values=cells(lines[i])
        const parts=headers.map((header,index)=>header && values[index] ? '**'+header+':** '+values[index] : '').filter(Boolean)
        if(parts.length) output.push('- '+parts.join(' · '))
        i++; count++
      }
      if(count) output.push('')
      i--
    } else output.push(lines[i])
  }
  return output.join('\n')
}
const read = <T,>(key:string, fallback:T):T => { try { const v=localStorage.getItem(key); return v ? JSON.parse(v) as T : fallback } catch { return fallback } }

function App(){
  const [tab,setTab] = useState<Tab>('Inicio')
  const [meals,setMeals] = useState<Meal[]>(()=>read('fitia.meals',[]))
  const [water,setWater] = useState(()=>read('fitia.water',0))
  const [weight,setWeight] = useState(()=>read('fitia.weight',''))
  const [apiKey,setApiKey] = useState(()=>localStorage.getItem('fitia.groqKey') || '')
  const [keyInput,setKeyInput] = useState(apiKey)
  const [showKey,setShowKey] = useState(false)
  const [settings,setSettings] = useState(false)
  const [mealModal,setMealModal] = useState(false)
  const [mealText,setMealText] = useState('')
  const [chat,setChat] = useState<{role:'user'|'assistant';content:string}[]>([])
  const [prompt,setPrompt] = useState('')
  const [busy,setBusy] = useState(false)
  const [toast,setToast] = useState('')
  const [photo,setPhoto] = useState<string|null>(null)
  const [testing,setTesting] = useState(false)
  const [onboardingDone,setOnboardingDone] = useState(()=>localStorage.getItem('fitia.onboardingComplete')==='true')
  const [introStep,setIntroStep] = useState(0)
  const [profile,setProfile] = useState(()=>read('fitia.profile',{name:'',age:'',sex:'',height:'',weight:'',goal:'',activity:'',diet:'',allergies:''}))
  const updateProfile=(key:string,value:string)=>setProfile((p:any)=>({...p,[key]:value}))
  const finishOnboarding=()=>{
    if(!profile.name.trim()||!profile.age||!profile.height||!profile.weight||!profile.goal||!profile.activity){notify('Completá los campos obligatorios.');return}
    setMeals([]);setWater(0);localStorage.setItem('fitia.meals','[]');localStorage.setItem('fitia.water','0');localStorage.setItem('fitia.profile',JSON.stringify(profile))
    localStorage.setItem('fitia.weight',JSON.stringify(profile.weight))
    localStorage.setItem('fitia.onboardingComplete','true')
    setWeight(profile.weight);setOnboardingDone(true);notify('Tu espacio está listo. ¡Bienvenido a Fitia!')
  }

  useEffect(()=>{localStorage.setItem('fitia.meals',JSON.stringify(meals))},[meals])
  useEffect(()=>{localStorage.setItem('fitia.water',JSON.stringify(water))},[water])
  useEffect(()=>{localStorage.setItem('fitia.weight',JSON.stringify(weight))},[weight])
  const notify=(s:string)=>{setToast(s);window.setTimeout(()=>setToast(''),2800)}
  const saveKey=()=>{const v=keyInput.trim();if(v)localStorage.setItem('fitia.groqKey',v);else localStorage.removeItem('fitia.groqKey');setApiKey(v);notify(v?'API Key guardada en este dispositivo.':'API Key eliminada.');}
  const getGroqModels=async(key:string)=>{
    const res=await fetch('https://api.groq.com/openai/v1/models',{headers:{Authorization:`Bearer ${key}`}})
    const data=await res.json()
    if(!res.ok) throw new Error(data?.error?.message || 'Groq no pudo listar los modelos. Revisá tu API Key.')
    const available=(data.data||[]).filter((m:any)=>m.active!==false).map((m:any)=>m.id)
    const preferred=['openai/gpt-oss-20b','llama-3.1-8b-instant','llama-3.3-70b-versatile']
    const matches=preferred.filter(id=>available.includes(id))
    if(!matches.length) throw new Error('Tu clave no tiene modelos de chat compatibles disponibles. Revisá los permisos en Groq Console.')
    return matches
  }
  const callGroq=async(messages:{role:'user'|'assistant'|'system';content:string}[])=>{
    if(!apiKey) throw new Error('Primero agregá tu API Key de Groq en Ajustes.')
    const models=await getGroqModels(apiKey)
    let lastError='No se pudo conectar con Groq.'
    for(const model of models){
      const res=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${apiKey}`},body:JSON.stringify({model,messages,temperature:0.6,max_completion_tokens:1800})})
      const data=await res.json()
      if(res.ok) return data.choices?.[0]?.message?.content || 'No recibí una respuesta.'
      lastError=data?.error?.message || lastError
      if(res.status!==400&&res.status!==404) break
    }
    throw new Error(lastError)
  }
  const sendChat=async()=>{
    const value=prompt.trim();if(!value||busy)return
    const next=[...chat,{role:'user' as const,content:value}];setChat(next);setPrompt('');setBusy(true)
    try{const answer=await callGroq([{role:'system',content:'Sos un asistente de nutrición general, amable y prudente. Ofrecé ideas prácticas, estimaciones orientativas y evitá diagnosticar o prescribir. No promuevas dietas extremas. Aclarà cuando una cantidad nutricional sea aproximada. IMPORTANTE: nunca uses tablas Markdown. Organizá comparaciones, ingredientes y porciones como listas con viñetas y etiquetas en negrita. Priorizá respuestas claras y compactas para celulares.'},...next]);setChat([...next,{role:'assistant',content:answer}])}
    catch(e){notify(e instanceof Error?e.message:'Error de conexión');setChat(next)}
    finally{setBusy(false)}
  }
  const addMeal=()=>{if(!mealText.trim())return notify('Escribí qué comiste para registrarlo.');setMeals([...meals,{id:Date.now(),name:'Comida',detail:mealText.trim(),kcal:0,time:new Date().toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'})}]);setMealText('');setMealModal(false);notify('Comida guardada en este dispositivo.')}
  const total=meals.reduce((s,m)=>s+m.kcal,0)
  const tabs:{name:Tab;icon:typeof Home;label:string}[]=[{name:'Inicio',icon:Home,label:'Inicio'},{name:'Comidas',icon:Utensils,label:'Comidas'},{name:'IA',icon:Sparkles,label:'IA'},{name:'Perfil',icon:Activity,label:'Perfil'}]
  const testKey=async()=>{setTesting(true);try{const candidate=keyInput.trim();if(!candidate)throw new Error('Pegá tu API Key primero.');const models=await getGroqModels(candidate);setApiKey(candidate);localStorage.setItem('fitia.groqKey',candidate);notify('Conexión verificada. Modelo disponible: '+models[0]);}catch(e){notify(e instanceof Error?e.message:'No se pudo verificar.')}finally{setTesting(false)}}
  if(!onboardingDone) return <div className="onboarding-shell">
    <header className="onboarding-top"><div className="brand"><div className="brand-mark"><Waves size={21}/></div><span>fitia<span className="brand-dot">.</span></span></div><span className="onboarding-step">{introStep===0?'BIENVENIDA':`PASO ${introStep} DE 3`}</span></header>
    <main className="onboarding-main">
      {introStep===0&&<section className="intro-screen"><div className="intro-orbit"><div className="intro-orbit-inner"><Waves size={48}/></div><span className="orbit-dot dot-one"/><span className="orbit-dot dot-two"/><span className="orbit-dot dot-three"/></div><span className="eyebrow">UN NUEVO COMIENZO</span><h1>Tu bienestar,<br/><em>a tu manera.</em></h1><p>Un espacio para conocer tus hábitos, organizar tus comidas y construir una relación más consciente con tu alimentación. Sin exigencias. A tu ritmo.</p><button className="primary-btn onboarding-cta" onClick={()=>setIntroStep(1)}>Comenzar <ArrowRight size={17}/></button><small>Te va a llevar unos minutos configurar tu espacio.</small></section>}
      {introStep===1&&<section className="setup-screen"><div className="setup-progress"><span style={{width:'33%'}}/></div><span className="eyebrow">PRIMERO, LO BÁSICO</span><h1>Conozcámonos.</h1><p>Estos datos nos ayudan a adaptar Fitia a vos. Los campos con * son obligatorios.</p><div className="setup-fields"><label>¿Cómo te llamás? *<input value={profile.name} onChange={e=>updateProfile('name',e.target.value)} placeholder="Tu nombre"/></label><div className="setup-two"><label>Edad *<input type="number" min="13" max="110" value={profile.age} onChange={e=>updateProfile('age',e.target.value)} placeholder="Ej. 28"/></label><label>Altura (cm) *<input type="number" min="100" max="250" value={profile.height} onChange={e=>updateProfile('height',e.target.value)} placeholder="Ej. 175"/></label></div><label>Peso actual (kg) *<input type="number" min="25" max="350" step="0.1" value={profile.weight} onChange={e=>updateProfile('weight',e.target.value)} placeholder="Ej. 75"/></label><label>Sexo (opcional)<select value={profile.sex} onChange={e=>updateProfile('sex',e.target.value)}><option value="">Prefiero no indicarlo</option><option value="Mujer">Mujer</option><option value="Varón">Varón</option><option value="Otro">Otro</option></select></label></div><div className="setup-actions"><button className="secondary-btn" onClick={()=>setIntroStep(0)}>Volver</button><button className="primary-btn" onClick={()=>{if(!profile.name.trim()||!profile.age||!profile.height||!profile.weight){notify('Completá nombre, edad, altura y peso.');return}setIntroStep(2)}}>Continuar <ArrowRight size={16}/></button></div></section>}
      {introStep===2&&<section className="setup-screen"><div className="setup-progress"><span style={{width:'66%'}}/></div><span className="eyebrow">TUS OBJETIVOS</span><h1>¿Qué te gustaría lograr?</h1><p>No hay respuestas correctas. Podés cambiar tus preferencias más adelante.</p><div className="choice-group"><label>Mi objetivo principal *</label>{[['mejorar','Mejorar mi alimentación'],['mantener','Mantener mi peso actual'],['bajar','Bajar de peso'],['subir','Subir de peso o ganar masa muscular'],['energia','Sentirme con más energía']].map(([v,l])=><button key={v} className={profile.goal===v?'choice selected':'choice'} onClick={()=>updateProfile('goal',v)}><span>{l}</span>{profile.goal===v&&<Check size={17}/>}</button>)}</div><div className="choice-group"><label>¿Cómo describirías tu actividad física? *</label>{[['baja','Baja · casi no hago ejercicio'],['ligera','Ligera · 1 a 2 días por semana'],['moderada','Moderada · 3 a 4 días por semana'],['alta','Alta · 5 o más días por semana']].map(([v,l])=><button key={v} className={profile.activity===v?'choice selected':'choice'} onClick={()=>updateProfile('activity',v)}><span>{l}</span>{profile.activity===v&&<Check size={17}/>}</button>)}</div><div className="setup-actions"><button className="secondary-btn" onClick={()=>setIntroStep(1)}>Volver</button><button className="primary-btn" onClick={()=>{if(!profile.goal||!profile.activity){notify('Elegí un objetivo y tu nivel de actividad.');return}setIntroStep(3)}}>Continuar <ArrowRight size={16}/></button></div></section>}
      {introStep===3&&<section className="setup-screen"><div className="setup-progress"><span style={{width:'100%'}}/></div><span className="eyebrow">UN POCO MÁS SOBRE VOS</span><h1>Hagámoslo personal.</h1><p>Contanos si hay algo que Fitia debería tener en cuenta. Todo esto es opcional.</p><div className="setup-fields"><label>Preferencias alimentarias<textarea value={profile.diet} onChange={e=>updateProfile('diet',e.target.value)} placeholder="Ej. vegetariana, sin gluten, como de todo..."/></label><label>Alergias o alimentos que evitás<textarea value={profile.allergies} onChange={e=>updateProfile('allergies',e.target.value)} placeholder="Ej. maní, lactosa, mariscos..."/></label></div><div className="privacy-note"><Activity size={16}/><span>Tu perfil se guarda en este dispositivo. Esta información no reemplaza una evaluación profesional.</span></div><div className="setup-actions"><button className="secondary-btn" onClick={()=>setIntroStep(2)}>Volver</button><button className="primary-btn" onClick={finishOnboarding}>Crear mi espacio <Check size={16}/></button></div></section>}
    </main><footer className="onboarding-footer">fitia<span className="brand-dot">.</span> <small>Tu bienestar, en equilibrio.</small></footer>
  </div>
  return <div className="app-shell compact-app">
    <aside className="sidebar"><div className="brand"><div className="brand-mark"><Waves size={21}/></div><span>fitia<span className="brand-dot">.</span></span></div><div className="side-label">TU ESPACIO</div><nav>{tabs.map(({name,icon:Icon,label})=><button key={name} className={'nav-item '+(tab===name?'active':'')} onClick={()=>setTab(name)}><Icon size={18}/><span>{label}</span></button>)}</nav><div className="sidebar-bottom"><div className="side-card"><div className="side-card-icon"><Sparkles size={18}/></div><b>Un hábito a la vez</b><p>La constancia vale más que la perfección.</p></div><button className="nav-item" onClick={()=>{setKeyInput(apiKey);setSettings(true)}}><Settings2 size={18}/> Ajustes</button><div className="user-mini"><div className="avatar">R</div><div><b>Mi espacio</b><small>Datos en este dispositivo</small></div></div></div></aside>
    <main className="main-area"><header className="topbar"><div className="mobile-brand"><div className="brand-mark"><Waves size={18}/></div><b>fitia<span className="brand-dot">.</span></b></div><div className="breadcrumb">Tu espacio <ChevronRight size={14}/><span>{tab}</span></div><div className="top-actions"><button className="icon-btn" onClick={()=>notify('No tenés notificaciones nuevas.')}><Bell size={18}/></button><button className="profile-button" onClick={()=>{setKeyInput(apiKey);setSettings(true)}}><Settings2 size={17}/><span>Ajustes</span><ChevronDown size={14}/></button></div></header>
    <div className="content compact-content">
      <div className="page-heading"><div><div className="eyebrow">TU BIENESTAR, A TU RITMO</div><h1>{tab==='Inicio'?'Hola, ¿cómo va tu día?':tab==='Comidas'?'Tus comidas':tab==='IA'?'Hablemos de comida':'Tu perfil'}<span className="heading-period">.</span></h1><p>{tab==='Inicio'?'Un resumen simple para acompañar tus hábitos.':tab==='Comidas'?'Registrá lo que comés, sin complicaciones.':tab==='IA'?'Ideas prácticas con ayuda de inteligencia artificial.':'Tus datos y preferencias personales.'}</p></div></div>
      {tab==='Inicio'&&<><section className="compact-summary"><div className="card compact-calories"><div className="compact-label"><span className="section-kicker">CALORÍAS DE HOY</span><span className="icon-tile amber"><Flame size={18}/></span></div><div className="compact-number">{total.toLocaleString('es-AR')} <small>kcal</small></div><div className="compact-track"><span style={{width:Math.min(100,total/2000*100)+'%'}}/></div><div className="compact-foot"><span>Consumidas</span><b>{Math.max(0,2000-total).toLocaleString('es-AR')} kcal disponibles*</b></div><small className="tiny-note">*Objetivo ilustrativo, configurable en tu perfil.</small></div><div className="card compact-water"><div className="compact-label"><span className="section-kicker">HIDRATACIÓN</span><span className="icon-tile blue"><Waves size={18}/></span></div><div className="compact-number">{water*250}<small> / 2.000 ml</small></div><div className="water-glasses compact-glasses">{Array.from({length:8},(_,i)=><button key={i} className={'glass '+(i<water?'filled':'')} onClick={()=>setWater(i+1)} aria-label={'Registrar '+(i+1)+' vasos'}><Waves size={13}/></button>)}</div><div className="compact-foot"><span>{water} vasos</span><button onClick={()=>setWater(Math.min(8,water+1))}><Plus size={14}/> Agregar</button></div></div></section><section className="section-block compact-meals"><div className="section-header"><div><span className="section-kicker">REGISTRO</span><h2>Comidas de hoy</h2></div><button className="text-button" onClick={()=>setTab('Comidas')}>Ver todas <ArrowRight size={14}/></button></div><div className="meal-list">{meals.length===0?<p className="empty-copy">Todavía no registraste comidas. Tu primer registro va a aparecer acá.</p>:meals.slice(0,3).map(m=><div className="meal-row" key={m.id}><div className="meal-emoji">🥗</div><div className="meal-info"><div className="meal-name">{m.name}<span>{m.time}</span></div><p>{m.detail}</p></div><div className="meal-kcal"><b>{m.kcal||'—'}</b><small>{m.kcal?'kcal':'sin estimar'}</small></div></div>)}</div><button className="add-meal-wide" onClick={()=>setMealModal(true)}><Plus size={16}/> Registrar comida</button></section><div className="compact-tip"><Sparkles size={17}/><span><b>¿Necesitás una idea?</b><small>Pedile a Fitia que te ayude a elegir qué comer.</small></span><button onClick={()=>setTab('IA')}><ArrowRight size={17}/></button></div></>}
      {tab==='Comidas'&&<section className="card page-card"><div className="section-header"><div><span className="section-kicker">HOY</span><h2>Tu registro</h2></div><button className="primary-btn" onClick={()=>setMealModal(true)}><Plus size={15}/> Agregar</button></div>{meals.length===0?<p className="empty-copy">Todavía no registraste comidas.</p>:meals.map(m=><div className="meal-row" key={m.id}><div className="meal-emoji">🥗</div><div className="meal-info"><div className="meal-name">{m.name}<span>{m.time}</span></div><p>{m.detail}</p></div><div className="meal-kcal"><b>{m.kcal||'—'}</b><small>{m.kcal?'kcal':'sin estimar'}</small></div></div>)}</section>}
      {tab==='IA'&&<section className="card chat-panel"><div className="chat-title"><div className="ai-orb"><Sparkles size={21}/></div><div><b>Asistente Fitia</b><small>{apiKey?'Conectado mediante tu clave de Groq':'Configurá Groq para empezar'}</small></div><button className="text-button" onClick={()=>{setKeyInput(apiKey);setSettings(true)}}><Settings2 size={15}/> API</button></div>{!apiKey&&<div className="connect-hint"><Sparkles size={17}/><span>Agregá tu API Key de Groq en Ajustes para conversar con el asistente.</span><button onClick={()=>{setKeyInput(apiKey);setSettings(true)}}>Configurar</button></div>}<div className="chat-messages">{chat.length===0?<div className="chat-welcome"><h2>¿Qué tenés ganas de comer?</h2><p>Preguntame por recetas, ingredientes o ideas para tus comidas.</p><div className="suggestions"><button onClick={()=>setPrompt('Dame tres ideas de cenas fáciles y económicas.')}>Ideas para cenar</button><button onClick={()=>setPrompt('Tengo pollo y arroz. ¿Qué puedo cocinar?')}>Tengo pollo y arroz</button><button onClick={()=>setPrompt('Ayudame a armar un desayuno equilibrado.')}>Desayunos</button></div></div>:chat.map((m,i)=><div className={'chat-bubble '+m.role} key={i}>{m.role==='assistant'?<ReactMarkdown remarkPlugins={[remarkGfm]}>{markdownTablesToLists(m.content)}</ReactMarkdown>:m.content}</div>)}{busy&&<div className="chat-bubble assistant">Pensando…</div>}</div><div className="chat-compose"><textarea value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Escribí tu consulta..." onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendChat()}}}/><button className="send-btn" onClick={sendChat} disabled={busy||!prompt.trim()}><ArrowRight size={18}/></button></div><small className="tiny-note">La IA brinda orientación general, no reemplaza a un profesional de salud.</small></section>}
      {tab==='Perfil'&&<section className="profile-grid"><div className="card page-card"><span className="section-kicker">DATOS PERSONALES</span><h2>Tu punto de partida</h2><label className="field-label">Peso actual (kg)</label><div className="weight-editor"><input value={weight} onChange={e=>setWeight(e.target.value)} inputMode="decimal"/><span>kg</span></div><div className="profile-divider"/><span className="section-kicker">ALMACENAMIENTO</span><p className="empty-copy">Tus comidas, hidratación y peso se guardan localmente en este dispositivo.</p><button className="text-button" onClick={()=>{const data={meals,water,weight};const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='fitia-backup.json';a.click();URL.revokeObjectURL(url)}}>Exportar copia de seguridad <ArrowRight size={14}/></button></div><div className="card page-card settings-shortcut"><span className="section-kicker">INTELIGENCIA ARTIFICIAL</span><h2>Groq API</h2><p className="empty-copy">{apiKey?'Tenés una clave configurada en este dispositivo.':'Conectá tu propia API Key para usar el asistente.'}</p><button className="primary-btn" onClick={()=>{setKeyInput(apiKey);setSettings(true)}}><Settings2 size={15}/> Configurar Groq</button></div></section>}
    </div><footer className="footer"><span>fitia<span className="brand-dot">.</span> <small>Tu bienestar, en equilibrio.</small></span><span>Los datos permanecen en este dispositivo.</span></footer></main>
    <button className="mobile-add" onClick={()=>setMealModal(true)}><Plus size={20}/></button><nav className="mobile-nav">{tabs.map(({name,icon:Icon,label})=><button key={name} className={tab===name?'selected':''} onClick={()=>setTab(name)}><Icon size={19}/><span>{label}</span></button>)}</nav>
    {settings&&<div className="modal-backdrop" onClick={()=>setSettings(false)}><div className="modal settings-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="section-kicker">CONFIGURACIÓN</span><h2>Conectar Groq</h2></div><button className="icon-btn" onClick={()=>setSettings(false)}><X size={18}/></button></div><p className="modal-desc">Pegá tu API Key para habilitar el asistente de Fitia. Se guarda únicamente en el almacenamiento local de este navegador.</p><label className="field-label">Groq API Key</label><div className="key-input-wrap"><input type={showKey?'text':'password'} value={keyInput} onChange={e=>setKeyInput(e.target.value)} placeholder="gsk_..." autoComplete="off"/><button onClick={()=>setShowKey(!showKey)}>{showKey?<EyeOff size={17}/>:<Eye size={17}/>}</button></div><div className="key-actions"><button className="primary-btn" onClick={saveKey}>Guardar clave</button><button className="secondary-btn" onClick={testKey} disabled={testing}>{testing?'Probando…':'Probar conexión'}</button></div>{apiKey&&<button className="remove-key" onClick={()=>{setKeyInput('');localStorage.removeItem('fitia.groqKey');setApiKey('');notify('Clave eliminada del dispositivo.')}}>Eliminar API Key</button>}<div className="security-note"><Activity size={15}/><span><b>Importante:</b> sin backend, la clave se utiliza directamente desde el navegador. No la compartas ni uses esta modalidad en dispositivos públicos. Cualquier persona con acceso al navegador podría inspeccionarla.</span></div><p className="tiny-note">Obtené tu clave en <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">Groq Console</a>. El uso está sujeto a los límites y condiciones de Groq.</p></div></div>}
    {mealModal&&<div className="modal-backdrop" onClick={()=>setMealModal(false)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="section-kicker">REGISTRO</span><h2>¿Qué comiste?</h2></div><button className="icon-btn" onClick={()=>setMealModal(false)}><X size={18}/></button></div><textarea className="meal-input" value={mealText} onChange={e=>setMealText(e.target.value)} placeholder="Ej. Dos tostadas con queso y un café..."/><div className="modal-tools"><button onClick={()=>notify('La carga de fotos se habilitará en una próxima mejora.')}><Camera size={16}/> Foto</button><button onClick={()=>notify('El registro por voz estará disponible próximamente.')}><Mic size={16}/> Voz</button></div><button className="primary-btn full" onClick={addMeal}>Guardar comida <Check size={15}/></button><small className="tiny-note">Los registros nuevos quedan guardados localmente. Las calorías no se estiman automáticamente todavía.</small></div></div>}
    {toast&&<div className="toast"><Check size={16}/>{toast}</div>}
  </div>
}
export default App

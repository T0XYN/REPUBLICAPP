import { useEffect, useState, type FormEvent } from 'react'
import { Activity, Archive, CalendarDays, CheckCircle2, Clock3, LayoutDashboard, LogOut, Menu, Package, Plus, Search, ShieldCheck, Users, X, AlertCircle, ClipboardList, Settings } from 'lucide-react'
import { supabase, isSupabaseConfigured } from './lib/supabase'

type Role = 'admin' | 'point_terminal' | 'stock_manager' | 'pending'
type Profile = { user_id: string; email: string | null; full_name: string | null; role: Role; active: boolean }
type Employee = { id: string; full_name: string; active: boolean; created_at: string }
type PointRow = { id: string; work_date: string; clock_in: string; clock_out: string | null; elapsed_minutes: number | null; net_minutes: number | null; employees: { full_name: string } | null }
type Section = 'Dashboard' | 'Ponto dos funcionários' | 'Funcionários' | 'Estoque' | 'Movimentações' | 'Relatórios' | 'Usuários' | 'Configurações'

const roleLabels: Record<Role,string> = { admin:'Administrador', point_terminal:'Terminal de ponto', stock_manager:'Responsável pelo estoque', pending:'Acesso pendente' }
const fmtTime = (value: string) => new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit'}).format(new Date(value))
const fmtMinutes = (value: number | null) => value == null ? '—' : `${Math.floor(value/60)}h ${String(value%60).padStart(2,'0')}min`

function App() {
  const [userId,setUserId] = useState<string|null>(null)
  const [profile,setProfile] = useState<Profile|null>(null)
  const [authReady,setAuthReady] = useState(false)
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [active,setActive] = useState<Section>('Dashboard')
  const [menuOpen,setMenuOpen] = useState(false)
  const [employees,setEmployees] = useState<Employee[]>([])
  const [points,setPoints] = useState<PointRow[]>([])
  const [profiles,setProfiles] = useState<Profile[]>([])
  const [employeeName,setEmployeeName] = useState('')
  const [employeeCode,setEmployeeCode] = useState('')
  const [savingEmployee,setSavingEmployee] = useState(false)
  const [editingId,setEditingId] = useState<string|null>(null)
  const [editName,setEditName] = useState('')
  const [editCodeId,setEditCodeId] = useState<string|null>(null)
  const [newCode,setNewCode] = useState('')
  const [pin,setPin] = useState('')
  const [punchBusy,setPunchBusy] = useState(false)
  const [punchResult,setPunchResult] = useState<{name:string;type:string;time:string;net:number|null}|null>(null)
  const [punchError,setPunchError] = useState('')
  const [search,setSearch] = useState('')

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return }
    let mounted = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event,session) => {
      if (!mounted) return
      setUserId(session?.user.id ?? null)
      if (!session) { setProfile(null); setAuthReady(true) }
    })
    void supabase.auth.getSession().then(({data}) => {
      if (!mounted) return
      setUserId(data.session?.user.id ?? null)
      setAuthReady(true)
    })
    return () => { mounted=false; subscription.unsubscribe() }
  },[])

  useEffect(() => {
    if (!supabase || !userId) { setProfile(null); return }
    let mounted = true
    void supabase.from('profiles').select('user_id,email,full_name,role,active').eq('user_id',userId).maybeSingle().then(({data,error}) => {
      if (!mounted) return
      if (error) setError(error.message)
      setProfile(data as Profile | null)
    })
    return () => { mounted=false }
  },[userId])

  const loadAdminData = async () => {
    if (!supabase || profile?.role !== 'admin') return
    const [e,p,u] = await Promise.all([
      supabase.from('employees').select('id,full_name,active,created_at').order('full_name'),
      supabase.from('point_sessions').select('id,work_date,clock_in,clock_out,elapsed_minutes,net_minutes,employees(full_name)').order('clock_in',{ascending:false}).limit(100),
      supabase.from('profiles').select('user_id,email,full_name,role,active').order('created_at',{ascending:false})
    ])
    if (e.error) setError(e.error.message); else setEmployees((e.data ?? []) as Employee[])
    if (p.error) setError(p.error.message); else setPoints((p.data ?? []) as unknown as PointRow[])
    if (u.error) setError(u.error.message); else setProfiles((u.data ?? []) as Profile[])
  }

  useEffect(() => { if (profile?.role === 'admin') void loadAdminData() },[profile?.role])

  const signIn = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const {error} = await supabase.auth.signInWithPassword({email:email.trim(),password})
    if (error) setError(error.message)
    setBusy(false)
  }
  const signOut = async () => { if (supabase) await supabase.auth.signOut(); setActive('Dashboard') }

  const createEmployee = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    setSavingEmployee(true); setError('')
    const {error} = await supabase.rpc('admin_create_employee',{p_full_name:employeeName.trim(),p_code:employeeCode})
    if (error) setError(error.message)
    else { setEmployeeName(''); setEmployeeCode(''); await loadAdminData() }
    setSavingEmployee(false)
  }
  const saveEmployee = async (employee: Employee) => {
    if (!supabase) return
    const {error} = await supabase.rpc('admin_update_employee',{p_employee_id:employee.id,p_full_name:editName.trim(),p_active:employee.active})
    if (error) setError(error.message)
    else { setEditingId(null); await loadAdminData() }
  }
  const changeEmployeeCode = async (id:string) => {
    if (!supabase) return
    const {error} = await supabase.rpc('admin_set_employee_code',{p_employee_id:id,p_code:newCode})
    if (error) setError(error.message)
    else { setEditCodeId(null); setNewCode(''); setError('Código atualizado com sucesso.') }
  }
  const toggleEmployee = async (employee:Employee) => {
    if (!supabase) return
    const {error} = await supabase.rpc('admin_update_employee',{p_employee_id:employee.id,p_full_name:employee.full_name,p_active:!employee.active})
    if (error) setError(error.message)
    else await loadAdminData()
  }
  const changeRole = async (target:Profile,role:Role) => {
    if (!supabase) return
    const {error} = await supabase.from('profiles').update({role}).eq('user_id',target.user_id)
    if (error) setError(error.message)
    else await loadAdminData()
  }
  const toggleProfile = async (target:Profile) => {
    if (!supabase) return
    const {error} = await supabase.from('profiles').update({active:!target.active}).eq('user_id',target.user_id)
    if (error) setError(error.message)
    else await loadAdminData()
  }

  const submitPunch = async () => {
    if (!supabase || !pin) return
    setPunchBusy(true); setPunchError(''); setPunchResult(null)
    const {data,error} = await supabase.rpc('punch_with_code',{p_code:pin})
    setPunchBusy(false); setPin('')
    if (error) { setPunchError(error.message); return }
    const row = Array.isArray(data) ? data[0] : data
    if (!row) { setPunchError('Não foi possível confirmar o registro.'); return }
    setPunchResult({name:row.employee_name,type:row.punch_type,time:row.punched_at,net:row.net_minutes})
    window.setTimeout(()=>setPunchResult(null),6500)
  }

  if (!isSupabaseConfigured || !supabase) return <div className="auth-screen"><div className="auth-card"><div className="brand-mark">R</div><span className="eyebrow">REPÚBLICA · GESTÃO</span><h1>Configuração inicial</h1><p>Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY nas variáveis de ambiente do projeto para conectar ao banco exclusivo do REPÚBLICA.</p><div className="config-note"><ShieldCheck size={18}/> Projeto Supabase: REPUBLICAPP</div></div></div>
  if (!authReady || (userId && !profile)) return <div className="auth-screen"><div className="auth-card"><div className="brand-mark">R</div><h1>Carregando acesso...</h1><p>Verificando seu perfil e permissões.</p>{error && <div className="error">{error}</div>}</div></div>
  if (!userId) return <div className="auth-screen"><form className="auth-card" onSubmit={signIn}><div className="brand-mark">R</div><span className="eyebrow">REPÚBLICA · GESTÃO</span><h1>Acesse sua conta</h1><p>Entre para administrar a equipe e acompanhar a operação do bar.</p><label className="field">E-mail<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="seu@email.com"/></label><label className="field">Senha<input type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Sua senha"/></label>{error && <div className="error">{error}</div>}<button className="primary" disabled={busy}>{busy?'Entrando...':'Entrar'}</button><small className="secure"><ShieldCheck size={14}/> Acesso protegido por autenticação.</small></form></div>
  if (!profile?.active || profile.role==='pending') return <div className="auth-screen"><div className="auth-card"><div className="brand-mark">R</div><h1>Acesso ainda não liberado</h1><p>Esta conta ainda não recebeu um perfil de acesso. Solicite ao administrador a liberação da sua função.</p><button className="primary" onClick={signOut}>Sair</button></div></div>

  if (profile.role === 'point_terminal') return <div className="terminal-screen"><div className="terminal-card"><div className="terminal-brand"><div className="brand-mark">R</div><span className="eyebrow">REPÚBLICA · PONTO</span></div><h1>Registrar ponto</h1><p>Digite seu código pessoal para registrar entrada ou saída.</p>{punchResult ? <div className="punch-success"><CheckCircle2 size={35}/><h2>{punchResult.type==='entrada'?'Entrada registrada':'Saída registrada'}</h2><b>{punchResult.name}</b><span>{fmtTime(punchResult.time)}</span>{punchResult.type==='saida' && <small>Tempo computado nesta jornada: {fmtMinutes(punchResult.net)}</small>}</div> : <><div className="pin-dots">{Array.from({length:Math.min(Math.max(pin.length,4),8)}).map((_,i)=><i key={i} className={i<pin.length?'filled':''}/>)}</div><div className="terminal-keypad">{['1','2','3','4','5','6','7','8','9','limpar','0','apagar'].map(key=><button key={key} className={key==='limpar'||key==='apagar'?'key utility':''} onClick={()=>{setPunchError('');if(key==='limpar')setPin('');else if(key==='apagar')setPin(v=>v.slice(0,-1));else if(pin.length<20)setPin(v=>v+key)}}>{key==='limpar'?'Limpar':key==='apagar'?'⌫':key}</button>)}</div>{punchError && <div className="error terminal-error"><AlertCircle size={15}/>{punchError}</div>}<button className="primary terminal-submit" disabled={!pin||punchBusy} onClick={()=>void submitPunch()}>{punchBusy?'Registrando...':'Confirmar ponto'}</button></>}<small className="terminal-footer">Cada colaborador deve utilizar seu próprio código.</small></div></div>

  if (profile.role === 'stock_manager') return <div className="auth-screen"><div className="auth-card"><div className="brand-mark">R</div><span className="eyebrow">REPÚBLICA · ESTOQUE</span><h1>Gestão de estoque</h1><p>O acesso ao módulo de estoque será habilitado nesta etapa seguinte.</p><button className="primary" onClick={signOut}>Sair</button></div></div>

  const nav: {label:Section;icon:typeof LayoutDashboard}[] = [
    {label:'Dashboard',icon:LayoutDashboard},{label:'Ponto dos funcionários',icon:Clock3},{label:'Funcionários',icon:Users},{label:'Estoque',icon:Package},{label:'Movimentações',icon:ClipboardList},{label:'Relatórios',icon:Activity},{label:'Usuários',icon:ShieldCheck},{label:'Configurações',icon:Settings}
  ]
  const filteredEmployees=employees.filter(e=>e.full_name.toLowerCase().includes(search.toLowerCase()))
  return <div className="shell">
    <aside className={menuOpen?'sidebar open':'sidebar'}><div className="brand"><div className="brand-mark small">R</div><div><b>REPÚBLICA</b><small>GESTÃO</small></div><button className="close-menu" onClick={()=>setMenuOpen(false)}><X/></button></div><div className="nav-caption">MENU PRINCIPAL</div><nav>{nav.map(({label,icon:Icon})=><button key={label} className={active===label?'nav-item selected':'nav-item'} onClick={()=>{setActive(label);setMenuOpen(false);setError('')}}><Icon size={18}/><span>{label}</span></button>)}</nav><div className="sidebar-bottom"><div className="tip"><Activity size={19}/><b>Gestão simplificada</b><p>Equipe, ponto e estoque organizados em um só lugar.</p></div><button className="nav-item" onClick={signOut}><LogOut size={18}/><span>Sair da conta</span></button><div className="profile"><div className="avatar">{(profile.full_name||'AD').split(' ').slice(0,2).map(s=>s[0]).join('').toUpperCase()}</div><div><b>{profile.full_name||profile.email}</b><small>{roleLabels[profile.role]}</small></div></div></div></aside>
    {menuOpen && <button className="backdrop" onClick={()=>setMenuOpen(false)} aria-label="Fechar menu"/>}
    <main className="main"><header className="topbar"><div className="crumb"><button className="menu-button" onClick={()=>setMenuOpen(true)}><Menu/></button>REPÚBLICA <span>/</span><b>{active}</b></div><div className="top-actions"><label className="search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar funcionários..."/></label><div className="avatar">AD</div></div></header>
      <div className="content"><div className="heading"><div><div className="eyebrow"><i/> PAINEL OPERACIONAL</div><h1>{active}</h1><p>Olá, {profile.full_name||'administrador'}. Acompanhe a operação do República.</p></div><div className="date"><CalendarDays size={16}/>{new Intl.DateTimeFormat('pt-BR',{dateStyle:'long'}).format(new Date())}</div></div>
        {error && <div className={error.includes('sucesso')?'notice':'error'}>{error}</div>}
        {active==='Dashboard' && <><section className="metrics"><Metric icon={Users} label="Funcionários ativos" value={String(employees.filter(e=>e.active).length).padStart(2,'0')} note="Equipe cadastrada"/><Metric icon={Clock3} label="Registros recentes" value={String(points.length).padStart(2,'0')} note="Últimas 100 jornadas"/><Metric icon={Package} label="Produtos em estoque" value="—" note="Módulo de estoque"/><Metric icon={Archive} label="Estoque baixo" value="—" note="Alertas de reposição"/></section><section className="panel"><div className="panel-head"><div><h2>Acesso rápido</h2><p>Atalhos para as rotinas do bar</p></div></div><div className="quick-grid"><Quick icon={Clock3} title="Controle de ponto" detail="Consultar jornadas registradas" onClick={()=>setActive('Ponto dos funcionários')}/><Quick icon={Users} title="Funcionários" detail="Cadastrar equipe e códigos" onClick={()=>setActive('Funcionários')}/><Quick icon={Package} title="Estoque" detail="Acessar produtos" onClick={()=>setActive('Estoque')}/><Quick icon={ClipboardList} title="Movimentações" detail="Entradas, saídas e perdas" onClick={()=>setActive('Movimentações')}/></div></section></>}
        {active==='Funcionários' && <section className="panel"><div className="panel-head"><div><h2>Cadastro da equipe</h2><p>Os códigos são armazenados como hash e não podem ser consultados em texto.</p></div></div><form className="employee-form" onSubmit={createEmployee}><label>Nome do funcionário<input required value={employeeName} onChange={e=>setEmployeeName(e.target.value)} placeholder="Nome completo"/></label><label>Código pessoal<input required inputMode="numeric" pattern="[0-9]+" value={employeeCode} onChange={e=>setEmployeeCode(e.target.value.replace(/\D/g,''))} placeholder="Código numérico"/></label><button className="primary" disabled={savingEmployee}><Plus size={15}/>{savingEmployee?'Salvando...':'Cadastrar funcionário'}</button></form><div className="table-wrap"><table><thead><tr><th>Funcionário</th><th>Situação</th><th>Ações</th></tr></thead><tbody>{filteredEmployees.map(employee=><tr key={employee.id}><td>{editingId===employee.id?<input className="inline-input" value={editName} onChange={e=>setEditName(e.target.value)}/>:<b>{employee.full_name}</b>}</td><td><span className={employee.active?'status green':'status gray'}>{employee.active?'Ativo':'Inativo'}</span></td><td className="actions">{editingId===employee.id?<><button className="text-action" onClick={()=>void saveEmployee({...employee,full_name:editName})}>Salvar</button><button className="text-action muted" onClick={()=>setEditingId(null)}>Cancelar</button></>:<><button className="text-action" onClick={()=>{setEditingId(employee.id);setEditName(employee.full_name)}}>Editar</button><button className="text-action" onClick={()=>void toggleEmployee(employee)}>{employee.active?'Desativar':'Ativar'}</button><button className="text-action" onClick={()=>{setEditCodeId(employee.id);setNewCode('')}}>Trocar código</button></>}</td></tr>)}</tbody></table>{filteredEmployees.length===0 && <p className="empty">Nenhum funcionário cadastrado ainda.</p>}</div>{editCodeId && <div className="inline-code"><label>Novo código pessoal<input inputMode="numeric" value={newCode} onChange={e=>setNewCode(e.target.value.replace(/\D/g,''))}/></label><button className="primary" onClick={()=>void changeEmployeeCode(editCodeId)}>Salvar código</button><button className="text-action muted" onClick={()=>setEditCodeId(null)}>Cancelar</button></div>}</section>}
        {active==='Ponto dos funcionários' && <section className="panel"><div className="panel-head"><div><h2>Histórico de ponto</h2><p>Entrada, saída e total computado com desconto fixo de 15 minutos.</p></div><button className="text-action" onClick={()=>void loadAdminData()}>Atualizar</button></div><div className="table-wrap"><table><thead><tr><th>Funcionário</th><th>Data</th><th>Entrada</th><th>Saída</th><th>Tempo computado</th></tr></thead><tbody>{points.map(point=><tr key={point.id}><td><b>{point.employees?.full_name||'Funcionário'}</b></td><td>{new Intl.DateTimeFormat('pt-BR').format(new Date(point.work_date+'T12:00:00'))}</td><td>{fmtTime(point.clock_in)}</td><td>{point.clock_out?fmtTime(point.clock_out):<span className="status amber">Em andamento</span>}</td><td>{fmtMinutes(point.net_minutes)}</td></tr>)}</tbody></table>{points.length===0 && <p className="empty">Nenhum ponto registrado ainda.</p>}</div></section>}
        {active==='Usuários' && <section className="panel"><div className="panel-head"><div><h2>Contas e permissões</h2><p>Defina quem administra, registra ponto ou gerencia estoque.</p></div></div><div className="table-wrap"><table><thead><tr><th>Conta</th><th>Perfil</th><th>Situação</th><th>Ações</th></tr></thead><tbody>{profiles.map(item=><tr key={item.user_id}><td><b>{item.full_name||item.email||item.user_id}</b><small className="subline">{item.email}</small></td><td><select className="role-select" value={item.role} disabled={item.user_id===userId} onChange={e=>void changeRole(item,e.target.value as Role)}><option value="admin">Administrador</option><option value="point_terminal">Terminal de ponto</option><option value="stock_manager">Responsável pelo estoque</option><option value="pending">Pendente</option></select></td><td>{item.active?'Ativo':'Bloqueado'}</td><td><button className="text-action" disabled={item.user_id===userId} onClick={()=>void toggleProfile(item)}>{item.active?'Bloquear':'Ativar'}</button></td></tr>)}</tbody></table>{profiles.length===0 && <p className="empty">Nenhuma conta encontrada.</p>}</div><div className="notice">Crie as contas de acesso no Supabase Authentication. Depois elas aparecerão aqui para receber a função correta.</div></section>}
        {active==='Estoque' && <section className="panel placeholder"><div className="placeholder-icon"><Package/></div><h2>Gestão de estoque</h2><p>Cadastro de produtos, quantidades, entradas, saídas, perdas e histórico. O acesso será restrito ao responsável designado.</p><span className="module-status">Próxima etapa de desenvolvimento</span></section>}
        {active==='Movimentações' && <section className="panel placeholder"><div className="placeholder-icon"><ClipboardList/></div><h2>Movimentações</h2><p>Histórico de entradas, saídas, perdas e ajustes de estoque.</p><span className="module-status">Próxima etapa de desenvolvimento</span></section>}
        {active==='Relatórios' && <section className="panel placeholder"><div className="placeholder-icon"><Activity/></div><h2>Relatórios</h2><p>Resumo de jornadas, horas computadas e movimentações do estoque.</p><span className="module-status">Em preparação</span></section>}
        {active==='Configurações' && <section className="panel placeholder"><div className="placeholder-icon"><Settings/></div><h2>Configurações</h2><p>Configurações administrativas do REPÚBLICA – Gestão.</p><span className="module-status">Em preparação</span></section>}
        <div className="footnote"><ShieldCheck size={14}/> Acesso controlado por perfil e permissões no banco de dados.</div>
      </div>
    </main>
  </div>
}
function Metric({icon:Icon,label,value,note}:{icon:typeof Users;label:string;value:string;note:string}) { return <div className="metric"><div className="metric-icon"><Icon size={19}/></div><span>{label}</span><b>{value}</b><small>{note}</small></div> }
function Quick({icon:Icon,title,detail,onClick}:{icon:typeof Users;title:string;detail:string;onClick:()=>void}) { return <button className="quick-item" onClick={onClick}><div className="quick-icon"><Icon size={18}/></div><div><b>{title}</b><small>{detail}</small></div><Plus size={15}/></button> }
export default App

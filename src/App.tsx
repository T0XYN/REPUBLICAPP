import { useState } from 'react'
import { Activity, Archive, ArrowDownToLine, ArrowUpFromLine, CalendarDays, ChevronDown, ClipboardList, Clock3, Gauge, LayoutDashboard, LogOut, Menu, Package, Plus, Search, Settings, ShieldCheck, Users, X } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type Section = 'Dashboard' | 'Ponto dos funcionários' | 'Funcionários' | 'Estoque' | 'Movimentações' | 'Relatórios' | 'Usuários' | 'Configurações'

function App() {
  const [active, setActive] = useState<Section>('Dashboard')
  const [menuOpen, setMenuOpen] = useState(false)
  const [pointOpen, setPointOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [logged, setLogged] = useState(false)

  const signIn = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setError(error.message)
    else setLogged(true)
    setBusy(false)
  }

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    setLogged(false)
  }

  if (!isSupabaseConfigured || !supabase) return <div className="auth-screen"><div className="auth-card"><div className="brand-mark">R</div><span className="eyebrow">REPÚBLICA · GESTÃO</span><h1>Configuração inicial</h1><p>O visual do sistema já está preparado. Para liberar o acesso, configure a URL e a chave pública do projeto Supabase nas variáveis de ambiente da publicação.</p><div className="config-note"><ShieldCheck size={18}/> Projeto independente: REPUBLICAPP</div></div></div>

  if (!logged) return <div className="auth-screen"><form className="auth-card" onSubmit={signIn}><div className="brand-mark">R</div><span className="eyebrow">REPÚBLICA · GESTÃO</span><h1>Acesse sua conta</h1><p>Entre para administrar a equipe e acompanhar a operação do bar.</p><label className="field">E-mail<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="seu@email.com"/></label><label className="field">Senha<input type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Sua senha"/></label>{error && <div className="error">{error}</div>}<button className="primary" disabled={busy}>{busy?'Entrando...':'Entrar'}</button><small className="secure"><ShieldCheck size={14}/> Acesso protegido por autenticação.</small></form></div>

  const nav: {label:Section;icon:typeof LayoutDashboard}[] = [
    {label:'Dashboard',icon:LayoutDashboard},
    {label:'Ponto dos funcionários',icon:Clock3},
    {label:'Funcionários',icon:Users},
    {label:'Estoque',icon:Package},
    {label:'Movimentações',icon:ClipboardList},
    {label:'Relatórios',icon:Activity},
    {label:'Usuários',icon:ShieldCheck},
    {label:'Configurações',icon:Settings},
  ]

  return <div className="shell">
    <aside className={menuOpen?'sidebar open':'sidebar'}>
      <div className="brand"><div className="brand-mark small">R</div><div><b>REPÚBLICA</b><small>GESTÃO</small></div><button className="close-menu" onClick={()=>setMenuOpen(false)}><X/></button></div>
      <div className="nav-caption">MENU PRINCIPAL</div>
      <nav>{nav.map(({label,icon:Icon})=><button key={label} className={active===label?'nav-item selected':'nav-item'} onClick={()=>{setActive(label);setMenuOpen(false)}}><Icon size={18}/><span>{label}</span></button>)}</nav>
      <div className="sidebar-bottom"><div className="tip"><Gauge size={19}/><b>Gestão simplificada</b><p>Equipe, ponto e estoque organizados em um só lugar.</p></div><button className="nav-item" onClick={signOut}><LogOut size={18}/><span>Sair da conta</span></button><div className="profile"><div className="avatar">AD</div><div><b>Administrador</b><small>Administração</small></div></div></div>
    </aside>
    {menuOpen && <button className="backdrop" onClick={()=>setMenuOpen(false)} aria-label="Fechar menu"/>}
    <main className="main">
      <header className="topbar"><div className="crumb"><button className="menu-button" onClick={()=>setMenuOpen(true)}><Menu/></button>REPÚBLICA <span>/</span><b>{active}</b></div><div className="top-actions"><label className="search"><Search size={16}/><input placeholder="Buscar..."/></label><div className="avatar">AD</div></div></header>
      <div className="content">
        <div className="heading"><div><div className="eyebrow"><i/> PAINEL OPERACIONAL</div><h1>{active}</h1><p>Bem-vindo ao sistema de gestão do República.</p></div><div className="date"><CalendarDays size={16}/>{new Intl.DateTimeFormat('pt-BR',{dateStyle:'long'}).format(new Date())}</div></div>
        {active==='Dashboard' ? <><section className="metrics"><Metric icon={Users} label="Funcionários ativos" value="—" note="Aguardando cadastro da equipe"/><Metric icon={Clock3} label="Pontos registrados hoje" value="—" note="Registros do dia"/><Metric icon={Package} label="Produtos em estoque" value="—" note="Itens cadastrados"/><Metric icon={Archive} label="Estoque baixo" value="—" note="Produtos que precisam de atenção"/></section><div className="columns"><section className="panel"><div className="panel-head"><div><h2>Acesso rápido</h2><p>Atalhos para as principais rotinas</p></div></div><div className="quick-grid"><Quick icon={Clock3} title="Terminal de ponto" detail="Registrar entrada e saída" onClick={()=>setPointOpen(true)}/><Quick icon={Users} title="Funcionários" detail="Cadastrar e gerenciar equipe" onClick={()=>setActive('Funcionários')}/><Quick icon={Package} title="Estoque" detail="Consultar produtos" onClick={()=>setActive('Estoque')}/><Quick icon={ClipboardList} title="Movimentações" detail="Entradas, saídas e perdas" onClick={()=>setActive('Movimentações')}/></div></section><section className="panel"><div className="panel-head"><div><h2>Resumo da operação</h2><p>Indicadores serão carregados do banco de dados</p></div></div><div className="empty-state"><Activity size={25}/><p>Assim que os módulos forem conectados, os dados aparecerão aqui.</p></div></section></div></> :
        active==='Ponto dos funcionários' ? <section className="panel placeholder"><div className="placeholder-icon"><Clock3/></div><h2>Controle de ponto</h2><p>O terminal ficará disponível no celular fixo do bar. Cada colaborador usará seu código pessoal para registrar o ponto.</p><button className="primary" onClick={()=>setPointOpen(true)}>Abrir terminal de ponto</button></section> :
        active==='Funcionários' ? <section className="panel placeholder"><div className="placeholder-icon"><Users/></div><h2>Gestão de funcionários</h2><p>Cadastro da equipe, códigos individuais, situação do vínculo e histórico de ponto.</p><span className="module-status">Módulo em preparação</span></section> :
        active==='Estoque' || active==='Movimentações' ? <section className="panel placeholder"><div className="placeholder-icon"><Package/></div><h2>{active}</h2><p>Cadastro de produtos, quantidades, entradas, saídas, perdas e histórico de movimentações.</p><span className="module-status">Módulo em preparação</span></section> :
        <section className="panel placeholder"><div className="placeholder-icon"><Settings/></div><h2>{active}</h2><p>Área administrativa do REPÚBLICA – Gestão.</p><span className="module-status">Módulo em preparação</span></section>}
        <div className="footnote"><ShieldCheck size={14}/> Os módulos serão liberados conforme o perfil e as permissões de cada usuário.</div>
      </div>
    </main>
    {pointOpen && <div className="modal-backdrop"><section className="point-modal"><button className="modal-close" onClick={()=>setPointOpen(false)}><X/></button><div className="placeholder-icon"><Clock3/></div><span className="eyebrow">REPÚBLICA · PONTO</span><h2>Terminal de ponto</h2><p>O terminal com código individual será conectado ao banco na próxima etapa.</p><div className="pin-preview"><span>•</span><span>•</span><span>•</span><span>•</span><span>•</span><span>•</span></div><div className="keypad-preview">{['1','2','3','4','5','6','7','8','9','⌫','0','OK'].map(key=><button key={key} disabled>{key}</button>)}</div></section></div>}
  </div>
}

function Metric({icon:Icon,label,value,note}:{icon:typeof Users;label:string;value:string;note:string}) {
  return <div className="metric"><div className="metric-icon"><Icon size={19}/></div><span>{label}</span><b>{value}</b><small>{note}</small></div>
}
function Quick({icon:Icon,title,detail,onClick}:{icon:typeof Users;title:string;detail:string;onClick:()=>void}) {
  return <button className="quick-item" onClick={onClick}><div className="quick-icon"><Icon size={18}/></div><div><b>{title}</b><small>{detail}</small></div><Plus size={15}/></button>
}
export default App

import Swal from "sweetalert2";
import {
  Activity,
  AlertCircle,
  BarChart3,
  Bell,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Code2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Filter,
  History,
  KeyRound,
  Layers,
  LayoutDashboard,
  Link2,
  LogOut,
  MapPin,
  Menu,
  Moon,
  MessageCircle,
  PackageSearch,
  Plus,
  QrCode,
  ReceiptText,
  Save,
  Search,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  UserCog,
  UserCheck,
  Ban,
  ShoppingBag,
  Smartphone,
  Store,
  Sun,
  Trash2,
  Truck,
  Upload,
  UsersRound,
  WalletCards,
  WifiOff,
  X,
  type LucideIcon,
} from "lucide-react";
import { createContext, type FormEvent, type ReactNode, useContext, useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import { API_URL, ApiError, api, clearToken, getToken, setToken, type AdminUser, type ApiTokenInfo, type UserStatus, type UserStatusCounts, type Company, type ManualOrder, type PostageSettings, type WidgetSettings } from "./lib/api";

type NavItem = {
  label: string;
  path: string;
  icon: LucideIcon;
};

type NavSection = {
  label: string;
  items: NavItem[];
};

type Order = {
  id: string;
  customer: string;
  email: string;
  product: string;
  value: string;
  date: string;
  tracking: string;
  currentStatus?: string;
  currentStatusLabel?: string;
  statusUpdatedAt?: string;
};

type ModalState = {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  status?: "success" | "warning" | "danger" | "info";
  children: ReactNode;
  primaryLabel?: string;
  secondaryLabel?: string;
};

const navSections: NavSection[] = [
  {
    label: "Principal",
    items: [
      { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
      { label: "Afiliados", path: "/indique", icon: UsersRound },
      { label: "Nova Recarga", path: "/novarecarga", icon: CreditCard },
      { label: "Histórico", path: "/extract", icon: History },
    ],
  },
  {
    label: "Vendas",
    items: [
      { label: "Envios", path: "/envios", icon: PackageSearch },
      { label: "Pedidos Manuais", path: "/pedidos-manuais", icon: ShoppingBag },
    ],
  },
  {
    label: "Configurações",
    items: [
      { label: "Integrações", path: "/integracoes", icon: Link2 },
      { label: "Nota Fiscal", path: "/dados-nf", icon: ReceiptText },
      { label: "Postagem", path: "/postagem", icon: Truck },
      { label: "Taxação", path: "/taxacao", icon: CircleDollarSign },
      { label: "Widget", path: "/widget-config", icon: Code2 },
      { label: "Api WhatsApp", path: "/zapi/config", icon: MessageCircle },
    ],
  },
];

const pageMeta: Record<string, { title: string; icon: LucideIcon }> = {
  "/dashboard": { title: "Dashboard", icon: LayoutDashboard },
  "/indique": { title: "Afiliados", icon: UsersRound },
  "/novarecarga": { title: "Nova Recarga", icon: CreditCard },
  "/extract": { title: "Histórico", icon: History },
  "/envios": { title: "Envios", icon: PackageSearch },
  "/pedidos-manuais": { title: "Pedidos Manuais", icon: ShoppingBag },
  "/integracoes": { title: "Integrações", icon: Link2 },
  "/dados-nf": { title: "Nota Fiscal", icon: ReceiptText },
  "/postagem": { title: "Postagem", icon: Truck },
  "/taxacao": { title: "Taxação", icon: CircleDollarSign },
  "/widget-config": { title: "Widget", icon: Code2 },
  "/zapi/config": { title: "Api WhatsApp", icon: MessageCircle },
  "/admin": { title: "Administração", icon: UserCog },
  "/admin/usuarios": { title: "Aprovação de usuários", icon: UserCheck },
};

const adminNavSection: NavSection = {
  label: "Administração",
  items: [
    { label: "Aprovação de usuários", path: "/admin/usuarios", icon: UserCheck },
    { label: "Recarga de créditos", path: "/admin", icon: UserCog },
  ],
};

type AuthUser = { id: string; name: string; email: string; isAdmin?: boolean };

type AuthState = {
  user: AuthUser | null;
  ready: boolean;
  setSession: (user: AuthUser | null) => void;
};

const AuthContext = createContext<AuthState | null>(null);

function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("Sessão indisponível");
  return value;
}

function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setReady(true);
      return;
    }
    api.me()
      .then((payload) => setUser(payload.user))
      .catch(() => {
        clearToken();
        setUser(null);
      })
      .finally(() => setReady(true));
  }, []);

  return <AuthContext.Provider value={{ user, ready, setSession: setUser }}>{children}</AuthContext.Provider>;
}

function Logo() {
  return (
    <div className="brand">
      <div className="brand-mark">
        <img src="/black-house-mark.png" alt="" />
      </div>
      <div>
        <strong>RastroCode</strong>
        <span>Tracking OS</span>
      </div>
    </div>
  );
}

function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const location = useLocation();
  const { user } = useAuth();

  return (
    <aside className={`sidebar ${open ? "open" : ""}`}>
      <Logo />
      <div className="store-switch">
        <Store size={17} color="#8B5CF6" />
        <span>{user?.name}</span>
        <ChevronDown size={15} color="#8B5CF6" />
      </div>

      {(user?.isAdmin ? [...navSections, adminNavSection] : navSections).map((section) => (
        <nav className="nav-section" key={section.label}>
          <div className="nav-heading">{section.label}</div>
          {section.items.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.path;
            return (
              <Link className={`nav-item ${active ? "active" : ""}`} to={item.path} onClick={onNavigate} key={item.path}>
                <Icon size={19} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      ))}
    </aside>
  );
}

type Theme = "light" | "dark";
const THEME_KEY = "rastreio-theme";

function readStoredTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    /* armazenamento indisponível */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function useTheme() {
  const [theme, setTheme] = useState<Theme>(readStoredTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* armazenamento indisponível */
    }
  }, [theme]);

  return { theme, toggleTheme: () => setTheme((t) => (t === "dark" ? "light" : "dark")) };
}

function Shell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, setSession } = useAuth();
  const meta = pageMeta[location.pathname] ?? pageMeta["/dashboard"];
  const Icon = meta.icon;
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="app-shell">
      <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
      <main className="content">
        <header className="topbar">
          <div className="page-title">
            <button className="icon-button mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Abrir menu">
              <Menu size={20} />
            </button>
            <span className="page-title-icon">
              <Icon size={27} strokeWidth={1.7} />
            </span>
            <h1>{meta.title}</h1>
          </div>
          <div className="topbar-actions">
            <button
              className="icon-button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Ativar modo claro" : "Ativar modo noturno"}
              title={theme === "dark" ? "Modo claro" : "Modo noturno"}
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button className="icon-button" aria-label="Notificações">
              <Bell size={18} />
            </button>
            <div className="profile-chip">
              <span className="avatar">{(user?.name || "?").charAt(0).toUpperCase()}</span>
              <div>
                <strong>{user?.name}</strong>
                <span>Conta ativa</span>
              </div>
            </div>
            <button
              className="icon-button"
              aria-label="Sair"
              onClick={() => {
                clearToken();
                setSession(null);
                navigate("/");
              }}
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}

function PageHead({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

function Metric({ label, value, sub, icon: Icon }: { label: string; value: string; sub?: string; icon: LucideIcon }) {
  return (
    <div className="card metric">
      <div className="metric-top">
        <span>{label}</span>
        <span className="metric-icon">
          <Icon size={18} />
        </span>
      </div>
      <div className="metric-value">{value}</div>
      {sub && <div className="metric-sub">{sub}</div>}
    </div>
  );
}

function Card({ title, subtitle, children, right }: { title?: string; subtitle?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card pad">
      {title && (
        <div className="card-title">
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

function SimulationModal({ modal, onClose }: { modal: ModalState | null; onClose: () => void }) {
  if (!modal) return null;
  const Icon = modal.icon ?? CheckCircle2;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="simulation-modal-title">
      <section className="modal-card">
        <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar modal">
          <X size={18} />
        </button>
        <div className="modal-head">
          <span className={`modal-icon ${modal.status ?? "info"}`}>
            <Icon size={24} />
          </span>
          <div>
            <h2 id="simulation-modal-title">{modal.title}</h2>
            {modal.subtitle && <p>{modal.subtitle}</p>}
          </div>
        </div>
        <div className="modal-body">{modal.children}</div>
        <div className="modal-actions">
          <button type="button" className="btn secondary" onClick={onClose}>{modal.secondaryLabel ?? "Cancelar"}</button>
          <button type="button" className="btn primary" onClick={onClose}>{modal.primaryLabel ?? "Concluir simulação"}</button>
        </div>
      </section>
    </div>
  );
}

function EventTimeline({ items }: { items: (string | [string, string])[] }) {
  return (
    <ol className="event-timeline">
      {items.map((item, index) => {
        const [title, detail] = typeof item === "string" ? [item] : item;
        return (
          <li key={title}>
            <span>{index + 1}</span>
            <p>
              {detail ? <strong>{title}</strong> : title}
              {detail && <><br />{detail}</>}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function MockQrCode() {
  return (
    <div className="mock-qr" aria-label="QR Code mockado">
      {Array.from({ length: 49 }).map((_, index) => (
        <span key={index} className={(index * 7 + index) % 5 < 2 ? "on" : ""} />
      ))}
    </div>
  );
}

function PixQrCode({ code, image }: { code: string; image?: string | null }) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(image ?? null);

  useEffect(() => {
    if (image) {
      setQrDataUrl(image.startsWith("data:") ? image : `data:image/png;base64,${image}`);
      return;
    }

    let active = true;
    QRCode.toDataURL(code, { width: 320, margin: 1 })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [code, image]);

  if (!qrDataUrl) {
    return <MockQrCode />;
  }

  return (
    <div className="pix-qr">
      <img src={qrDataUrl} alt="QR Code Pix" />
      <span>Escaneie para pagar via Pix</span>
    </div>
  );
}

function Field({
  label,
  value,
  type = "text",
  placeholder,
  full,
  as = "input",
  name,
  required,
  options,
}: {
  label: string;
  value?: string;
  type?: string;
  placeholder?: string;
  full?: boolean;
  as?: "input" | "textarea" | "select";
  name?: string;
  required?: boolean;
  options?: Array<{ value: string; label: string }>;
}) {
  const selectOptions = options ?? [
    { value: "MG", label: "Minas Gerais" },
    { value: "SP", label: "São Paulo" },
    { value: "RJ", label: "Rio de Janeiro" },
    { value: "PR", label: "Paraná" },
  ];
  return (
    <div className={`field ${full ? "full" : ""}`}>
      <label>{label}</label>
      {as === "textarea" ? (
        <textarea name={name} required={required} defaultValue={value} placeholder={placeholder} />
      ) : as === "select" ? (
        <select name={name} required={required} defaultValue={value}>
          <option value="">Selecione</option>
          {selectOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
        </select>
      ) : (
        <input name={name} required={required} type={type} defaultValue={value} placeholder={placeholder} />
      )}
    </div>
  );
}

function SupportStrip() {
  return (
    <div className="support-strip">
      <a className="support-link" href="#">
        <MessageCircle size={20} />
        <div>
          <strong>Suporte Individual</strong>
          <div className="metric-sub">Tire suas dúvidas aqui</div>
        </div>
      </a>
      <a className="support-link" href="#">
        <UsersRound size={20} />
        <div>
          <strong>Comunidade RastroCode</strong>
          <div className="metric-sub">Networking e avisos importantes</div>
        </div>
      </a>
    </div>
  );
}

function LoginPage() {
  const navigate = useNavigate();
  const { code } = useParams();
  const { user, ready, setSession } = useAuth();
  const [mode, setMode] = useState<"login" | "register" | "forgot">(code ? "register" : "login");
  const [modal, setModal] = useState<ModalState | null>(null);
  const [loading, setLoading] = useState(false);
  const referral = code ? decodeURIComponent(code) : undefined;

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "");
    const email = String(data.get("email") || "");
    const password = String(data.get("password") || "");
    const remember = data.get("remember") === "on";

    setLoading(true);
    try {
      if (mode === "forgot") {
        const result = await api.forgotPassword(email);
        setModal({
          title: "Redefinição de senha",
          subtitle: result.message,
          icon: KeyRound,
          status: "success",
          children: result.devResetUrl ? (
            <p className="metric-sub">O e-mail não está configurado nesta máquina. <a href={result.devResetUrl}>Abrir link de redefinição</a>.</p>
          ) : (
            <p className="metric-sub">Confira a caixa de entrada deste e-mail.</p>
          ),
        });
        return;
      }

      const auth = mode === "login"
        ? await api.login(email, password)
        : await api.register(name, email, password, referral);
      if ("pending" in auth) {
        setMode("login");
        setModal({
          title: "Cadastro recebido",
          subtitle: auth.message,
          icon: Clock3,
          status: "success",
          primaryLabel: "Entendi",
          children: <p className="metric-sub">Você poderá entrar com seu e-mail e senha assim que o acesso for aprovado.</p>,
        });
        return;
      }
      setToken(auth.token, mode === "login" ? remember : true);
      setSession(auth.user);
      navigate("/dashboard");
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined;
      if (code === "account_pending" || code === "account_blocked") {
        setModal({
          title: code === "account_pending" ? "Aguardando aprovação" : "Conta bloqueada",
          subtitle: error instanceof Error ? error.message : "",
          icon: code === "account_pending" ? Clock3 : Ban,
          status: code === "account_pending" ? "warning" : "danger",
          primaryLabel: "Fechar",
          children: null,
        });
        return;
      }
      setModal({
        title: mode === "login" ? "Falha no login" : mode === "register" ? "Falha no cadastro" : "Falha ao enviar",
        subtitle: error instanceof Error ? error.message : "Não foi possível autenticar.",
        icon: AlertCircle,
        status: "danger",
        children: <p className="metric-sub">Não foi possível concluir a solicitação. Confira os dados informados e tente novamente.</p>,
      });
    } finally {
      setLoading(false);
    }
  }

  if (!ready) return <div className="login-page"><p className="metric-sub">Carregando...</p></div>;
  if (user) return <Navigate to="/dashboard" replace />;

  const title = mode === "login" ? "Painel de usuário" : mode === "register" ? "Criar nova conta" : "Redefinir senha";
  const subtitle = mode === "login"
    ? "Insira seus dados de acesso"
    : mode === "register"
      ? referral ? `Cadastro indicado por ${referral}` : "Cadastre uma loja para acessar o painel"
      : "Informe o e-mail da conta para receber o link";

  return (
    <div className="login-page">
      <section className="login-art">
        <Logo />
        <h1>Rastreio, notas e mensagens em um painel só.</h1>
        <p>Mock navegável com o visual do projeto de referência, pronto para evoluir para integração real.</p>
      </section>
      <section className="login-card-wrap">
        <form className="login-card" onSubmit={handleAuth}>
          <div className="brand-mark">
            <img src="/black-house-mark.png" alt="" />
          </div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
          <div className="grid">
            {mode === "register" && (
              <div className="field">
                <label>Nome da loja</label>
                <input name="name" required />
              </div>
            )}
            <div className="field">
              <label>Email</label>
              <input name="email" type="email" required />
            </div>
            {mode !== "forgot" && (
              <div className="field">
                <label>Senha</label>
                <input name="password" type="password" required minLength={8} />
              </div>
            )}
            {mode === "login" && (
              <div className="button-row" style={{ justifyContent: "space-between" }}>
                <label className="inline-check">
                  <input name="remember" type="checkbox" defaultChecked />
                  Lembrar de mim
                </label>
                <button className="metric-sub" type="button" onClick={() => setMode("forgot")}>
                  Esqueceu sua senha?
                </button>
              </div>
            )}
            <button className="btn primary" type="submit" disabled={loading}>
              <KeyRound size={16} />
              {loading ? "Enviando..." : mode === "login" ? "Acessar" : mode === "register" ? "Cadastrar" : "Enviar link"}
            </button>
          </div>
          <div className="split-line">ou</div>
          <button
            className="btn secondary"
            type="button"
            onClick={() => setMode(mode === "login" ? "register" : "login")}
          >
            {mode === "login" ? "Criar nova conta" : "Já tenho conta"}
          </button>
        </form>
      </section>
      <SimulationModal modal={modal} onClose={() => setModal(null)} />
    </div>
  );
}

function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") || "");
    setLoading(true);
    setError("");
    try {
      const auth = await api.resetPassword(params.get("token") || "", password);
      setToken(auth.token, true);
      setSession(auth.user);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível redefinir a senha.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <section className="login-art">
        <Logo />
        <h1>Defina uma nova senha.</h1>
        <p>O link vale por 30 minutos e só pode ser usado uma vez.</p>
      </section>
      <section className="login-card-wrap">
        <form className="login-card" onSubmit={handleSubmit}>
          <h2>Nova senha</h2>
          <p>Use pelo menos 8 caracteres.</p>
          <div className="grid">
            <div className="field">
              <label>Senha</label>
              <input name="password" type="password" required minLength={8} />
            </div>
            {error && <p className="metric-sub">{error}</p>}
            <button className="btn primary" type="submit" disabled={loading}>
              <KeyRound size={16} />
              {loading ? "Salvando..." : "Salvar senha"}
            </button>
          </div>
          <div className="split-line">ou</div>
          <Link className="btn secondary" to="/">Voltar ao login</Link>
        </form>
      </section>
    </div>
  );
}

function DashboardPage() {
  const { user } = useAuth();
  const [modal, setModal] = useState<ModalState | null>(null);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.getDashboard()
      .then((payload) => {
        setData(payload);
        setError("");
      })
      .catch((err) => {
        setData(null);
        setError(err instanceof Error ? err.message : "Falha ao carregar dashboard");
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="page">
        <PageHead title="Dashboard" subtitle="Carregando dados do painel..." />
        <Card>
          <p className="metric-sub">Buscando créditos, faturamento e pedidos no backend.</p>
        </Card>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="page">
        <PageHead title="Dashboard" subtitle="Não foi possível carregar o painel." />
        <Card>
          <p className="metric-sub">{error || "Confira se o backend está ativo e autenticado."}</p>
        </Card>
      </div>
    );
  }

  const dashboard = data;

  return (
    <div className="page">
      <PageHead title={`Olá ${user?.name}, bem-vindo!`} subtitle="Acompanhe créditos, faturamento e pedidos recentes." />
      <div className="notice">
        <Bot size={24} color="#8B5CF6" />
        <div>
          <span className="badge">Novidade</span>
          <h3>{dashboard.aiNotice.title}</h3>
          <p>{dashboard.aiNotice.description}</p>
          <button
            className="btn soft"
            style={{ marginTop: 10 }}
            onClick={() =>
              setModal({
                title: "Chat de IA ativado",
                subtitle: "Simulação do primeiro atendimento automático.",
                icon: Bot,
                status: "success",
                children: (
                  <EventTimeline
                    items={[
                      "Lead pergunta onde está o pedido pelo widget.",
                      "IA identifica o código JLSFQPN3E4BR e consulta o status mockado.",
                      "Cliente recebe resposta com previsão, link de rastreio e canal de suporte.",
                    ]}
                  />
                ),
              })
            }
          >
            Entendi
          </button>
        </div>
      </div>
      <div className="grid cols-5">
        <Metric label="Créditos disponíveis" value={String(dashboard.stats.creditsAvailable)} icon={WalletCards} />
        <Metric label="Envios pendentes" value={String(dashboard.stats.pendingShipments)} icon={PackageSearch} />
        <Metric label="Pedidos hoje" value={String(dashboard.stats.todayOrders)} sub="Pagos aprovados" icon={ShoppingBag} />
        <Metric label="Faturamento total" value={dashboard.stats.totalRevenue} sub={`${dashboard.stats.processedOrders} pedidos processados`} icon={BarChart3} />
        <Metric label="Faturamento hoje" value={dashboard.stats.todayRevenue} sub="Vendas aprovadas hoje" icon={CircleDollarSign} />
      </div>
      <div className="grid cols-2">
        <Card title="Resumo de Pedidos" subtitle="Faturamento dos últimos 7 dias" right={<span className="badge success">{dashboard.stats.last7DaysOrders} pedidos</span>}>
          <div className="metric-value">{dashboard.stats.last7DaysRevenue}</div>
          <div className="chart">
            {dashboard.chart.map(({ day, value, revenue }: { day: string; value: number; revenue: string }) => (
              <div className="bar" key={day}>
                <div className="bar-fill" style={{ height: `${value}%` }} title={revenue} />
                <label>{day}</label>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Pedidos Recentes" subtitle="Acompanhe seus pedidos mais recentes" right={<Link className="btn soft" to="/envios">Ver todos</Link>}>
          <OrdersTable compact items={dashboard.recentOrders} />
        </Card>
      </div>
      <SupportStrip />
      <SimulationModal modal={modal} onClose={() => setModal(null)} />
    </div>
  );
}

function OrdersTable({ compact = false, items = [] }: { compact?: boolean; items?: Order[] }) {
  const visibleOrders = compact ? items.slice(0, 5) : items;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Cliente</th>
            <th>Produto</th>
            <th>Rastreio</th>
            <th>Valor</th>
          </tr>
        </thead>
        <tbody>
          {visibleOrders.map((order) => (
            <tr key={order.id}>
              <td>{order.id}</td>
              <td>
                <strong>{order.customer}</strong>
                <span>{order.email}</span>
              </td>
              <td>{order.product}</td>
              <td>
                <span className="badge">{order.tracking}</span>
              </td>
              <td>{order.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AffiliatePage() {
  const [modal, setModal] = useState<ModalState | null>(null);
  const [affiliate, setAffiliate] = useState<any>({
    totalReferrals: 0,
    commissionRate: 20,
    programStatus: "Ativo",
    referralLink: "",
    referrals: [],
  });

  useEffect(() => {
    api.getAffiliate().then(setAffiliate).catch(() => undefined);
  }, []);

  return (
    <div className="page">
      <PageHead title="Indique e Ganhe" subtitle="Indique novos usuários e receba 20% de comissão sobre recargas." />
      <div className="grid cols-3">
        <Metric label="Total de indicados" value={String(affiliate.totalReferrals)} icon={UsersRound} />
        <Metric label="Taxa de comissão" value={`${affiliate.commissionRate}%`} icon={CircleDollarSign} />
        <Metric label="Programa" value={affiliate.programStatus} icon={ShieldCheck} />
      </div>
      <div className="grid cols-2">
        <Card title="Seu Link de Indicação" subtitle="Compartilhe este link para indicar novos usuários">
          <div className="field">
            <input value={affiliate.referralLink} readOnly />
          </div>
          <div className="button-row" style={{ marginTop: 14 }}>
            <button
              className="btn primary"
              onClick={() =>
                setModal({
                  title: "Link copiado",
                  subtitle: "O link de indicação foi enviado para a área de transferência mockada.",
                  icon: Copy,
                  status: "success",
                  children: <p className="metric-sub">{affiliate.referralLink}</p>,
                })
              }
            >
              <Copy size={16} />Copiar Link
            </button>
            <button
              className="btn secondary"
              onClick={() =>
                setModal({
                  title: "Compartilhamento pronto",
                  subtitle: "Simulação dos canais disponíveis para enviar o convite.",
                  icon: Share2,
                  children: (
                    <div className="button-row">
                      <button className="btn soft">WhatsApp</button>
                      <button className="btn soft">E-mail</button>
                      <button className="btn soft">Copiar texto</button>
                    </div>
                  ),
                })
              }
            >
              <Share2 size={16} />Compartilhar Link
            </button>
          </div>
          <ul className="feature-list">
            <li><Check size={15} />Você recebe 20% em créditos sobre cada recarga do indicado.</li>
            <li><Check size={15} />Os créditos são adicionados automaticamente ao seu saldo.</li>
          </ul>
        </Card>
        <Card title="Meus Indicados" subtitle="Acompanhe todos os usuários indicados por você" right={<span className="badge">{affiliate.totalReferrals} indicados</span>}>
          {affiliate.referrals?.length ? (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Loja</th><th>E-mail</th></tr></thead>
                <tbody>
                  {affiliate.referrals.map((item: { id: string; name: string; email: string }) => (
                    <tr key={item.id}><td>{item.name}</td><td>{item.email}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              <UsersRound size={38} />
              <strong>Nenhum indicado ainda</strong>
              <p>Compartilhe seu link e comece a ganhar comissões.</p>
            </div>
          )}
        </Card>
      </div>
      <SupportStrip />
      <SimulationModal modal={modal} onClose={() => setModal(null)} />
    </div>
  );
}

function RechargePage() {
  const [modal, setModal] = useState<ModalState | null>(null);
  const [pendingPix, setPendingPix] = useState<{ externalId: string; title: string; credits: number } | null>(null);
  const [packs, setPacks] = useState([
    { id: "pkg-50", title: "50 créditos", description: "Ideal para começar", price: "R$ 79,00", credits: 50 },
    { id: "pkg-110", title: "100 + 10 bônus", description: "Uso regular", price: "R$ 149,00", credits: 110 },
    { id: "pkg-280", title: "250 + 30 bônus", description: "Pacote popular", price: "R$ 349,00", credits: 280, tag: "Popular" },
    { id: "pkg-580", title: "500 + 80 bônus", description: "Crescimento", price: "R$ 649,00", credits: 580, tag: "Recomendado" },
    { id: "pkg-1210", title: "1000 + 210 bônus", description: "Máximo desempenho", price: "R$ 1.190,00", credits: 1210, tag: "Escalado" },
  ]);

  useEffect(() => {
    api.getRechargePackages().then((payload) => setPacks(payload.packages)).catch(() => undefined);
  }, []);

  // ponytail: polling a cada 3s enquanto o modal do PIX está aberto; SSE/websocket se virar gargalo
  useEffect(() => {
    if (!pendingPix) return;
    const timer = setInterval(async () => {
      try {
        const payload = await api.getPluggouPixStatus(pendingPix.externalId);
        if (payload.status !== "paid") return;
        setPendingPix(null);
        setModal({
          title: "Pagamento confirmado!",
          subtitle: `${pendingPix.title} • ${pendingPix.credits} créditos adicionados`,
          icon: CheckCircle2,
          status: "success",
          primaryLabel: "Concluir",
          children: <p className="metric-sub">Seu saldo atual é de {payload.balance} créditos.</p>,
        });
      } catch {
        // falha de rede: tenta de novo no próximo ciclo
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [pendingPix]);

  async function openPix(pack: { id: string; title: string; price: string; credits: number }) {
    try {
      const payload = await api.createPluggouPix(pack.id);
      setPendingPix({ externalId: payload.payment.externalId, title: pack.title, credits: pack.credits });
      setModal({
        title: "Aguardando pagamento PIX",
        subtitle: `${pack.title} • ${pack.price}`,
        icon: QrCode,
        status: "info",
        primaryLabel: "Fechar",
        children: (
          <div className="grid cols-2">
            <PixQrCode code={payload.payment.pixCopyPaste} image={payload.payment.pixQrCode} />
            <div>
              <div className="modal-summary">
                <div className="modal-summary-row"><span>Pacote</span><strong>{pack.title}</strong></div>
                <div className="modal-summary-row"><span>Valor</span><strong>{pack.price}</strong></div>
                <div className="modal-summary-row"><span>Créditos</span><strong>{pack.credits}</strong></div>
                <div className="modal-summary-row"><span>Transação</span><strong>{payload.payment.externalId}</strong></div>
              </div>
              <code className="code-box">{payload.payment.pixCopyPaste}</code>
            </div>
          </div>
        ),
      });
    } catch (error) {
      setModal({
        title: "Erro ao gerar PIX",
        subtitle: error instanceof Error ? error.message : "Falha na Pluggou",
        icon: AlertCircle,
        status: "danger",
        children: <p className="metric-sub">Confira se o backend está ativo e autenticado.</p>,
      });
    }
  }

  return (
    <div className="page">
      <PageHead title="Recarga de Créditos" subtitle="Escolha um pacote para ativar novos envios." />
      <div className="button-row" style={{ marginBottom: 16 }}>
        <button className="btn primary">Pacotes de Créditos</button>
        <button className="btn secondary">Planos Mensais</button>
      </div>
      <div className="grid cols-5">
        {packs.map((pack) => (
          <div className="package-card" key={pack.id}>
            {pack.tag && <span className="badge warning">{pack.tag}</span>}
            <h3>{pack.title}</h3>
            <p>{pack.description}</p>
            <div className="metric-value">{pack.price}</div>
            <p>Você recebe {pack.credits} créditos</p>
            <button
              className="btn primary"
              style={{ width: "100%", marginTop: 16 }}
              onClick={() => openPix(pack)}
            >
              Recarregar
            </button>
          </div>
        ))}
      </div>
      <Card title="Pagamento via PIX" subtitle="Após selecionar um pacote, você receberá o QR Code para pagamento instantâneo." right={<QrCode color="#8B5CF6" />}>
        <p className="metric-sub">Os créditos são adicionados automaticamente à sua conta.</p>
      </Card>
      <SupportStrip />
      <SimulationModal modal={modal} onClose={() => { setModal(null); setPendingPix(null); }} />
    </div>
  );
}

function HistoryPage() {
  const [rows, setRows] = useState<Array<{ id?: string; description: string; credits: string; date: string }>>([]);

  useEffect(() => {
    api.getExtract().then((payload) => setRows(payload.rows)).catch(() => undefined);
  }, []);

  return (
    <div className="page">
      <PageHead title="Histórico de créditos" subtitle="Veja todas as movimentações de créditos em sua conta." />
      <Card>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Descrição</th><th>Créditos</th><th>Data</th></tr>
            </thead>
            <tbody>
              {rows.map((row: any) => (
                <tr key={row.id ?? `${row.description}-${row.date}`}>
                  <td>{row.description}</td>
                  <td><span className="badge success">{row.credits}</span></td>
                  <td>{row.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <SupportStrip />
    </div>
  );
}

function parseOrderDay(value: string) {
  const match = value.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
}

function ShipmentsPage() {
  const [modal, setModal] = useState<ModalState | null>(null);
  const [orders, setOrders] = useState<ManualOrder[]>([]);
  const [error, setError] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [customer, setCustomer] = useState("");
  const [applied, setApplied] = useState({ from: "", to: "", customer: "" });

  useEffect(() => {
    let active = true;
    const refresh = () => api.getManualOrders().then((data) => {
      if (active) setOrders(data.orders);
    }).catch((err) => {
      if (active) setError(err instanceof Error ? err.message : "Falha ao carregar envios");
    });
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const visible = orders.filter((order) => {
    const day = parseOrderDay(order.date);
    const query = applied.customer.trim().toLowerCase();
    if (applied.from && day && day < applied.from) return false;
    if (applied.to && day && day > applied.to) return false;
    if (query && !`${order.customer} ${order.email}`.toLowerCase().includes(query)) return false;
    return true;
  });
  const total = visible.reduce((sum, order) => sum + parseBrl(order.value), 0);
  const posted = visible.filter((order) => order.tracking).length;
  const money = total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  return (
    <div className="page">
      <PageHead title="Envios" subtitle="Envios manuais e via API desta conta." />
      {error && <p className="metric-sub">{error}</p>}
      <div className="grid cols-3">
        <Metric label="Total de envios" value={String(visible.length)} icon={PackageSearch} />
        <Metric label="Aguardando envio" value={String(visible.length - posted)} icon={AlertCircle} />
        <Metric label="Postados" value={String(posted)} icon={CheckCircle2} />
      </div>
      <Card title="Filtros" subtitle="Refine a lista por data e cliente">
        <div className="form-grid">
          <div className="field">
            <label>Data inicial</label>
            <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </div>
          <div className="field">
            <label>Data final</label>
            <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </div>
          <div className="field">
            <label>Cliente</label>
            <input placeholder="Nome ou e-mail do cliente..." value={customer} onChange={(event) => setCustomer(event.target.value)} />
          </div>
          <div className="button-row" style={{ alignItems: "end" }}>
            <button className="btn primary" type="button" onClick={() => setApplied({ from, to, customer })}>
              <Filter size={16} />Filtrar
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() => {
                setFrom("");
                setTo("");
                setCustomer("");
                setApplied({ from: "", to: "", customer: "" });
              }}
            >
              <X size={16} />Limpar
            </button>
          </div>
        </div>
      </Card>
      <Card title="Todos os Envios" subtitle={`${visible.length} envios encontrados • Valor total: ${money}`}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Cliente</th><th>Produtos</th><th>Valor</th><th>Data</th><th>Origem do pedido</th><th>Rastreio</th><th>NFE</th><th>E-mail</th><th>WhatsApp</th><th>Ações</th></tr>
            </thead>
            <tbody>
              {visible.length === 0 && (
                <tr><td colSpan={10}>Nenhum envio desta conta.</td></tr>
              )}
              {visible.map((order) => (
                <tr key={order.id}>
                  <td><strong>{order.customer}</strong><span>{order.email}</span></td>
                  <td>{order.product}</td>
                  <td>{order.value}</td>
                  <td>{order.date}</td>
                  <td>{order.source === "api" ? "API" : "Manual"}</td>
                  <td><span className="badge">{order.tracking || "Sem rastreio"}</span></td>
                  <td>
                    <button className="btn soft" type="button" onClick={() => api.openManualOrderInvoice(order.id).catch((err) => setError(err.message))}>
                      <FileText size={14} />Ver NFE
                    </button>
                  </td>
                  <td><span className={`badge ${order.emailStatus === "Enviado" ? "success" : "warning"}`}>{order.emailStatus}</span></td>
                  <td>
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() =>
                        setModal({
                          title: "Mensagem de rastreio",
                          subtitle: `Texto para ${order.customer}`,
                          icon: MessageCircle,
                          children: <p className="metric-sub">Olá {order.customer}, seu código de rastreio é {order.tracking || "ainda não gerado"}.</p>,
                        })
                      }
                    >
                      <MessageCircle size={14} />Mensagem
                    </button>
                  </td>
                  <td>
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() =>
                        setModal({
                          title: "Detalhes do envio",
                          subtitle: order.tracking || order.id,
                          icon: PackageSearch,
                          children: (
                            <div className="modal-summary">
                              <div className="modal-summary-row"><span>Cliente</span><strong>{order.customer}</strong></div>
                              <div className="modal-summary-row"><span>Produto</span><strong>{order.product}</strong></div>
                              <div className="modal-summary-row"><span>Valor</span><strong>{order.value}</strong></div>
                              <div className="modal-summary-row"><span>Nota</span><strong>{order.nfeStatus}</strong></div>
                              <div className="modal-summary-row"><span>Origem</span><strong>{order.source === "api" ? "API" : "Tela"}</strong></div>
                            </div>
                          ),
                        })
                      }
                    >
                      <ExternalLink size={14} />Detalhes
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <SimulationModal modal={modal} onClose={() => setModal(null)} />
    </div>
  );
}

function parseBrl(value: string) {
  return Number(value.replace(/[^\d,]/g, "").replace(",", ".")) || 0;
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

const orderApiExample = (token: string) => [
  `curl -X POST "${API_URL}/v1/orders"`,
  `-H "Authorization: Bearer ${token}"`,
  '-H "Content-Type: application/json"',
  '-H "Idempotency-Key: pedido-123"',
  `-d '{"customer":"Maria","email":"maria@example.com","product":"Queijo","value":"32,23"}'`,
].join(" " + String.fromCharCode(92) + "\n  ");

function OrderApiCard({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  const [apiToken, setApiToken] = useState<ApiTokenInfo | null>(null);
  const [freshSecret, setFreshSecret] = useState("");
  const [tokenBusy, setTokenBusy] = useState(true);
  const [tokenError, setTokenError] = useState("");
  const [existingSecret, setExistingSecret] = useState("");
  const commandToken = freshSecret || existingSecret.trim();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.getApiToken()
      .then((data) => setApiToken(data.apiToken))
      .catch((err) => setTokenError(err.message))
      .finally(() => setTokenBusy(false));
  }, []);

  async function handleIssueToken() {
    setTokenBusy(true);
    setTokenError("");
    setCopied(false);
    try {
      const data = await api.createApiToken();
      setApiToken(data.apiToken);
      setFreshSecret(data.token);
      setExistingSecret("");
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : "Falha ao gerar token");
    } finally {
      setTokenBusy(false);
    }
  }

  async function handleRevokeToken() {
    setTokenBusy(true);
    setTokenError("");
    try {
      await api.revokeApiToken();
      setApiToken(null);
      setFreshSecret("");
      setExistingSecret("");
      setCopied(false);
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : "Falha ao revogar token");
    } finally {
      setTokenBusy(false);
    }
  }

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(freshSecret);
      setCopied(true);
    } catch {
      setTokenError("Não foi possível copiar. Selecione o token e copie manualmente.");
    }
  }

  return (
    <Card
      title={title}
      subtitle={subtitle}
      right={apiToken ? <span className="badge success">Ativo</span> : <span className="badge warning">Sem token</span>}
    >
      {apiToken ? (
        <p className="metric-sub">
          Prefixo {apiToken.prefix}… · criado em {formatWhen(apiToken.createdAt)} · último uso {apiToken.lastUsedAt ? formatWhen(apiToken.lastUsedAt) : "ainda não usado"}
        </p>
      ) : (
        <p className="metric-sub">Nenhum token ativo. O segredo aparece uma única vez.</p>
      )}
      <div className="button-row">
        <button className="btn primary" type="button" onClick={handleIssueToken} disabled={tokenBusy}>
          <KeyRound size={16} />{apiToken ? "Gerar novo token" : "Gerar token"}
        </button>
        {apiToken && (
          <button className="btn secondary" type="button" onClick={handleRevokeToken} disabled={tokenBusy}>
            <Trash2 size={16} />Revogar
          </button>
        )}
      </div>
      {freshSecret && (
        <div className="field" style={{ marginTop: 16 }}>
          <label>Token</label>
          <input readOnly value={freshSecret} aria-label="Token de API" />
          <div className="button-row">
            <button className="btn secondary" type="button" onClick={copySecret}>
              <Copy size={16} />{copied ? "Copiado" : "Copiar"}
            </button>
          </div>
          <p className="metric-sub">Este token só aparece agora. Gerar outro invalida este.</p>
        </div>
      )}
      {tokenError && <p className="metric-sub">{tokenError}</p>}
      {apiToken && !freshSecret && (
        <label className="field" style={{ marginTop: 16 }}>
          Token ativo para preencher o comando
          <input type="password" autoComplete="off" value={existingSecret} onChange={(event) => setExistingSecret(event.target.value)} />
        </label>
      )}
      {commandToken && <pre className="api-example">{orderApiExample(commandToken)}</pre>}
      {children}
    </Card>
  );
}

function ManualOrdersPage() {
  const location = useLocation();
  const [modal, setModal] = useState<ModalState | null>(null);
  const [orders, setOrders] = useState<ManualOrder[]>([]);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    api.getManualOrders().then((data) => setOrders(data.orders)).catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (location.hash === "#api") document.getElementById("api")?.scrollIntoView({ block: "start" });
  }, [location.hash]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const { order } = await api.createManualOrder({
        customer: String(form.get("customer")),
        email: String(form.get("email")),
        product: String(form.get("product")),
        value: String(form.get("value")),
      });
      setOrders((current) => [order, ...current]);
      setCreating(false);
      setSuccess(
        order.emailStatus === "Enviado"
          ? `Pedido criado e e-mail enviado com sucesso. Código de rastreio: ${order.tracking}.`
          : `Pedido criado com sucesso. Status do e-mail: ${order.emailStatus}. Código de rastreio: ${order.tracking}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao criar pedido");
    } finally {
      setSaving(false);
    }
  }

  const total = orders.reduce((sum, order) => sum + parseBrl(order.value), 0);

  return (
    <div className="page">
      <PageHead
        title="Pedidos Manuais"
        subtitle="Crie e gerencie pedidos sem integração com plataformas."
        action={
          <div className="button-row">
            <button
              className="btn secondary"
              onClick={() =>
                setModal({
                  title: "Importação CSV",
                  subtitle: "Simulação da leitura de uma planilha de pedidos.",
                  icon: Upload,
                  children: (
                    <EventTimeline
                      items={[
                        "Arquivo pedidos-setembro.csv selecionado.",
                        "1 pedido válido encontrado e 0 linhas rejeitadas.",
                        "Pedido ficou pendente para geração de rastreio.",
                      ]}
                    />
                  ),
                })
              }
            >
              <Upload size={16} />Importar CSV
            </button>
            <button className="btn primary" onClick={() => { setError(""); setSuccess(""); setCreating(true); }}>
              <Plus size={16} />Criar Pedido
            </button>
          </div>
        }
      />
      <div className="grid cols-2">
        <Metric label="Total de pedidos" value={String(orders.length)} icon={ShoppingBag} />
        <Metric label="Valor total" value={total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} icon={CircleDollarSign} />
      </div>
      {success && (
        <div className="form-success" role="status" aria-live="polite">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{success}</span>
        </div>
      )}
      <div id="api">
        <OrderApiCard title="API de pedidos" subtitle="Gere um token para criar pedidos por HTTP." />
      </div>
      <Card title="Histórico de Pedidos Manuais" subtitle={`Total: ${orders.length}`}>
        {error && !creating && (
          <div className="form-error" role="alert" aria-live="assertive">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Cliente</th><th>Produtos</th><th>Valor</th><th>Data</th><th>Código de rastreio</th><th>Status</th><th>NFE</th><th>E-mail rastreio</th></tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <strong>
                      {order.customer}
                      {order.source === "api" && <span className="badge">API</span>}
                    </strong>
                    <span>{order.email}</span>
                  </td>
                  <td>{order.product} (1x)</td>
                  <td>R$ {order.value}</td>
                  <td>{order.date}</td>
                  <td><span className="badge">{order.tracking}</span></td>
                  <td><span className={`badge ${order.currentStatus === "delivered" ? "success" : "info"}`}>{order.currentStatusLabel || "Pedido postado"}</span></td>
                  <td>
                    <button className="badge success" onClick={() => api.openManualOrderInvoice(order.id).catch((err) => setError(err.message))} title={order.invoiceName}>
                      <FileText size={12} /> {order.nfeStatus}
                    </button>
                  </td>
                  <td><span className={`badge ${order.emailStatus === "Enviado" ? "success" : order.emailStatus === "Falhou" ? "danger" : "warning"}`}>{order.emailStatus}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {creating && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="manual-order-title">
          <form className="modal-card" onSubmit={handleCreate}>
            <button type="button" className="modal-close" onClick={() => setCreating(false)} aria-label="Fechar modal">
              <X size={18} />
            </button>
            <div className="modal-head">
              <span className="modal-icon info"><Plus size={24} /></span>
              <div>
                <h2 id="manual-order-title">Criar pedido manual</h2>
                <p>Preencha os dados do pedido. A nota fiscal será gerada com os dados cadastrados em Nota Fiscal.</p>
              </div>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <Field label="Cliente" name="customer" required />
                <Field label="E-mail" name="email" type="email" required />
                <Field label="Produto" name="product" required />
                <Field label="Valor" name="value" placeholder="32,23" required />
              </div>
              {error && (
                <div className="form-error" role="alert" aria-live="assertive">
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
            </div>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setCreating(false)}>Cancelar</button>
              <button type="submit" className="btn primary" disabled={saving}>{saving ? "Enviando..." : "Criar pedido"}</button>
            </div>
          </form>
        </div>
      )}
      <SimulationModal modal={modal} onClose={() => setModal(null)} />
    </div>
  );
}

function IntegrationsPage() {
  const [modal, setModal] = useState<ModalState | null>(null);
  const integrations = [
    ["Shopify", "Integre sua loja Shopify para enviar automaticamente códigos de rastreamento.", Store, "Recomendado"],
    ["Checkouts", "Conecte Vega, Zedy, Luna, Adoorei e ggCheckout por webhook.", CreditCard, ""],
    ["API Pública", "Envie pedidos via REST API do seu sistema próprio, site custom ou Lovable.", Code2, "Novo"],
  ] as const;
  return (
    <div className="page">
      <PageHead title="Integrações" subtitle="Conecte sua loja e automatize notificações para seus clientes." />
      <h3>Plataformas disponíveis</h3>
      <div className="grid cols-3">
        {integrations.map(([name, desc, Icon, tag]) => (
          <div className="integration-card" key={name}>
            {tag && <span className="badge warning">{tag}</span>}
            <Icon size={28} color="#8B5CF6" />
            <h3>{name}</h3>
            <p>{desc}</p>
            <ul className="feature-list">
              <li><Check size={15} />{name === "API Pública" ? "Autenticação por token" : "Webhook automático"}</li>
              <li><Check size={15} />Rastreio e NFE automáticos</li>
              <li><Check size={15} />Configuração simples</li>
            </ul>
            <button
              className="btn primary"
              onClick={() => {
                if (name === "API Pública") {
                  document.getElementById("envios-api")?.scrollIntoView({ block: "start" });
                  return;
                }
                setModal({
                  title: `Configurar ${name}`,
                  subtitle: "Fluxo mockado de conexão e validação.",
                  icon: Icon,
                  primaryLabel: "Salvar integração",
                  children: (
                    <div className="grid">
                      <div className="form-grid">
                        <Field label="Nome da integração" value={name} />
                        <Field label="Webhook URL" value="https://app.rastrocode.site/webhook/mock" />
                        <Field label="Token de API" value="rk_live_mock_123456" full />
                      </div>
                      <EventTimeline
                        items={[
                          "Credenciais recebidas e criptografadas.",
                          "Webhook de teste enviado com pedido fictício.",
                          "Pedido aparece em Envios com rastreio e NFE automáticos.",
                        ]}
                      />
                    </div>
                  ),
                });
              }}
            >
              Configurar {name}
            </button>
          </div>
        ))}
      </div>
      <div id="envios-api">
        <OrderApiCard title="Envios via API" subtitle="Cadastre os dados da empresa em Nota Fiscal e tenha saldo disponível antes de enviar. Cada novo envio usa um crédito.">
          <p className="metric-sub">Use uma chave de idempotência por pedido e repita a mesma chave e os mesmos dados ao reenviar a requisição. A resposta inclui o ID e o código de rastreio.</p>
          <p className="metric-sub"><code>GET /api/v1/orders/:id</code> consulta o envio. <code>GET /api/v1/orders/:id/invoice</code> baixa o PDF com o mesmo token.</p>
        </OrderApiCard>
      </div>
      <Card title="Status das integrações" subtitle="Conexões com plataformas">
        <div className="empty-state">
          <Layers size={38} />
          <strong>Configure uma plataforma acima para começar</strong>
        </div>
      </Card>
      <SimulationModal modal={modal} onClose={() => setModal(null)} />
    </div>
  );
}

const emptyCompany: Company = {
  cnpj: "",
  stateRegistration: "",
  legalName: "",
  zipCode: "",
  street: "",
  number: "",
  district: "",
  city: "",
  state: "",
  complement: "",
};

const invoiceStates = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

function InvoicePage() {
  const [modal, setModal] = useState<ModalState | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [saved, setSaved] = useState(false);

  const [cepQuery, setCepQuery] = useState("");
  const [cepMessage, setCepMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [searchingCep, setSearchingCep] = useState(false);

  useEffect(() => {
    if (cepQuery.length !== 8) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    let active = true;
    async function lookup() {
      try {
        const response = await fetch(`https://viacep.com.br/ws/${cepQuery}/json/`, {
          signal: controller.signal, referrerPolicy: "no-referrer",
        });
        if (!response.ok) throw new Error();
        const address = await response.json();
        if (!active) return;
        if (address.erro) {
          setCepMessage("CEP não encontrado. Confira o CEP ou preencha o endereço manualmente.");
          return;
        }
        if (!address.localidade || !invoiceStates.includes(address.uf)) throw new Error();
        setCompany(current => current && ({
          ...current, street: address.logradouro || "", district: address.bairro || "",
          city: address.localidade, state: address.uf,
        }));
        setCepMessage(address.logradouro && address.bairro
          ? "Endereço preenchido. Confira os dados antes de salvar."
          : "CEP geral. Complete os campos de endereço em branco.");
      } catch {
        if (active) setCepMessage("Consulta indisponível. Preencha o endereço manualmente.");
      } finally {
        clearTimeout(timeout);
        if (active) setSearchingCep(false);
      }
    }
    void lookup();
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [cepQuery]);

  useEffect(() => {
    api.getCompany().then((data) => {
      setSaved(Boolean(data.company));
      setCompany(data.company ?? emptyCompany);
    });
  }, []);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (searchingCep || saving) return;
    setSaving(true);
    try {
      const data = await api.saveCompany(Object.fromEntries(new FormData(event.currentTarget)) as Company);
      setCompany(data.company);
      setSaved(true);
      await Swal.fire({
        icon: "success",
        title: "Configurações salvas com sucesso!",
        text: "Os dados fiscais da empresa foram atualizados.",
        confirmButtonText: "OK",
        confirmButtonColor: "#6d28d9",
      });
    } catch (err) {
      await Swal.fire({
        icon: "error",
        title: "Não foi possível salvar",
        text: err instanceof Error ? err.message : "Tente novamente.",
        confirmButtonText: "Fechar",
        confirmButtonColor: "#6d28d9",
      });
    } finally {
      setSaving(false);
    }
  }

  if (!company) return <div className="page"><p className="metric-sub">Carregando...</p></div>;
  const c = company;

  return (
    <form className="page" onSubmit={handleSave}>
      <PageHead title="Configuração da Nota Fiscal" subtitle="Configure os dados da sua empresa para emissão das notas fiscais." />
      {!saved && <span className="badge warning">Dados ainda não salvos para sua empresa</span>}
      <Card title="Dados da Empresa" subtitle="Informações básicas para emissão da nota fiscal" right={<Building2 color="#8B5CF6" />}>
        <div className="form-grid">
          <Field label="CNPJ" name="cnpj" value={c.cnpj} required />
          <Field label="Inscrição Estadual (Opcional)" name="stateRegistration" value={c.stateRegistration} placeholder="Digite a inscrição estadual" />
          <Field label="Nome/Razão Social" name="legalName" value={c.legalName} required full />
        </div>
      </Card>
      <Card title="Endereço da Empresa" subtitle="Endereço fiscal da empresa" right={<MapPin color="#8B5CF6" />}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="invoice-cep">CEP</label>
            <input id="invoice-cep" name="zipCode" inputMode="numeric" autoComplete="postal-code"
              placeholder="00000-000" value={c.zipCode} pattern="[0-9]{5}-?[0-9]{3}"
              aria-describedby="cep-message"
              onChange={event => {
                const digits = event.target.value.replace(/\D/g, "").slice(0, 8);
                if (digits === c.zipCode.replace(/\D/g, "")) return;
                setCompany({ ...c, zipCode: digits.replace(/^(\d{5})(\d+)/, "$1-$2") });
                setCepQuery(digits);
                setSearchingCep(digits.length === 8);
                setCepMessage(digits.length === 8 ? "Consultando CEP…" : "");
              }} />
            <small id="cep-message" role="status">{cepMessage || "Digite os 8 números para buscar o endereço."}</small>
          </div>
          <div className="field">
            <label htmlFor="invoice-street">Endereço</label>
            <input id="invoice-street" name="street" readOnly={searchingCep} value={c.street}
              onChange={event => setCompany({ ...c, street: event.target.value })} />
          </div>
          <Field label="Número" name="number" value={c.number} />
          <div className="field">
            <label htmlFor="invoice-district">Bairro</label>
            <input id="invoice-district" name="district" readOnly={searchingCep} value={c.district}
              onChange={event => setCompany({ ...c, district: event.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="invoice-city">Município</label>
            <input id="invoice-city" name="city" readOnly={searchingCep} value={c.city}
              onChange={event => setCompany({ ...c, city: event.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="invoice-state">UF</label>
            <select id="invoice-state" name="state" disabled={searchingCep} value={c.state}
              onChange={event => setCompany({ ...c, state: event.target.value })}>
              <option value="">Selecione</option>
              {invoiceStates.map(uf => <option key={uf} value={uf}>{uf}</option>)}
            </select>
          </div>
          <Field label="Complemento (Opcional)" name="complement" value={c.complement} placeholder="Apartamento, sala, andar, etc." full />
        </div>
        <div className="button-row" style={{ marginTop: 16 }}>
          <button
            type="button"
            className="btn secondary"
            onClick={() =>
              setModal({
                title: "Limpar dados fiscais",
                subtitle: "Confirmação mockada antes de apagar o formulário.",
                icon: Trash2,
                status: "warning",
                primaryLabel: "Limpar formulário",
                children: <p className="metric-sub">Esta ação removeria CNPJ, razão social e endereço fiscal da tela.</p>,
              })
            }
          >
            <Trash2 size={16} />Limpar Dados
          </button>
          <button
            type="button"
            className="btn soft"
            onClick={() =>
              setModal({
                title: "Exemplo de nota fiscal",
                subtitle: "Prévia mockada da DANFE gerada com os dados atuais.",
                icon: FileText,
                children: (
                  <div className="modal-summary">
                    <div className="modal-summary-row"><span>Emitente</span><strong>{c.legalName}</strong></div>
                    <div className="modal-summary-row"><span>CNPJ</span><strong>{c.cnpj}</strong></div>
                    <div className="modal-summary-row"><span>Município</span><strong>{c.city} - {c.state}</strong></div>
                  </div>
                ),
              })
            }
          >
            <ExternalLink size={16} />Ver Exemplo
          </button>
          <button type="submit" className="btn primary" disabled={searchingCep || saving}>
            <Save size={16} />{saving ? "Salvando..." : "Salvar Configuração"}
          </button>
        </div>
      </Card>
      <SimulationModal modal={modal} onClose={() => setModal(null)} />
    </form>
  );
}

function PostageBlock({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <section className="postage-block">
      <header>
        <h3>{title}</h3>
        <p>{subtitle}</p>
      </header>
      <div className="postage-body">{children}</div>
    </section>
  );
}

type TemplateTiming = Pick<PostageSettings, "processingHours" | "deliveryDays" | "intervalMinutes" | "statusEvents">;

const statusTemplates = [
  {
    id: "international_complete",
    processingHours: 96, deliveryDays: 30,
    title: "Fluxo Internacional Completo",
    description: "Rastreio internacional detalhado com 24 etapas (origem China → entrega Brasil).",
    events: ["Confirmado", "Centro Preparação", "Separação", "Qualidade", "Embalado", "Etiqueta", "Coletado Origem", "Centro Origem", "Documentação", "Despacho", "Embarque", "Trânsito Internacional", "Chegada Brasil", "Centro Importação", "Aduana", "Liberado Aduana", "Distribuição Nacional", "Transporte Regional", "Centro Regional", "Separado Local", "Transporte Entrega", "Unidade Local", "Saiu para Entrega", "Entregue"],
  },
  {
    id: "prolonged",
    processingHours: 48, deliveryDays: 20,
    title: "Envio Prolongado",
    description: "Fluxo longo com 14 eventos.",
    events: ["Postado", "Coletado", "Saiu da unidade de origem", "Passando por centro de triagem", "Chegou ao estado vizinho", "Chegou perto de você", "Em redistribuição", "Unidade final", "Saiu para Entrega", "Retornou ao centro de distribuição", "Entrega reprogramada", "Saiu para Entrega (2ª tentativa)", "Em rota final", "Entregue"],
  },
  {
    id: "fast",
    processingHours: 8, deliveryDays: 15,
    title: "Envio Rápido",
    description: "Entrega nacional padrão com 6 eventos.",
    events: ["Postado", "Coletado", "Em Trânsito", "Centro de Distribuição", "Saiu para Entrega", "Entregue"],
  },
  {
    id: "intermediate",
    processingHours: 24, deliveryDays: 18,
    title: "Envio Intermediário",
    description: "Fluxo intermediário com 10 eventos.",
    events: ["Postado", "Coletado", "Em Trânsito", "Centro de Distribuição", "Passando por triagem", "Em redistribuição", "Unidade final", "Saiu para Entrega", "Em rota final", "Entregue"],
    comingSoon: true,
  },
] as const;

const previewPages = { home: "Página Inicial", tracking: "Página de Rastreio", taxed: "Pedido Taxado" };
type PreviewPage = keyof typeof previewPages;

function PostagePreview({ settings, view }: { settings: PostageSettings; view: PreviewPage }) {
  const [index, setIndex] = useState(Math.min(2, (settings.statusEvents?.length ?? 1) - 1));
  const [page, setPage] = useState<Awaited<ReturnType<typeof api.previewPostage>>>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    api.previewPostage(settings, view, index)
      .then(result => { if (active) setPage(result); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "Falha ao carregar o preview."); });
    return () => { active = false; };
  }, [settings, view, index]);

  if (error) return <p role="alert">{error}</p>;
  if (!page) return <p role="status">Carregando preview…</p>;
  const origin = new URL(API_URL, window.location.href).origin;
  const html = page.html.replace("<head>", `<head><base href="${origin}/"><style>body{pointer-events:none}</style>`);
  return (
    <div className="postage-preview">
      <p>{settings.city} · {settings.state.toUpperCase()} · Envio {settings.shippingType} · {settings.deliveryDays} dias úteis · Postagem {settings.postingDelayHours === 0 ? "imediata" : `em ${settings.postingDelayHours}h`}</p>
      {view === "tracking" && (
        <label>Etapa simulada (horário de Brasília)
          <select value={index} onChange={event => setIndex(Number(event.target.value))}>
            {page.schedule.map((step, i) => <option key={i} value={i}>{step.label} · {step.date}</option>)}
          </select>
        </label>
      )}
      <iframe sandbox="" title={previewPages[view]} srcDoc={html} />
    </div>
  );
}

function PostagePage() {
  const [modal, setModal] = useState<ModalState | null>(null);
  const [postage, setPostage] = useState<PostageSettings>({
    carrier: "Venice Logística",
    shippingType: "nacional",
    city: "Ribeirão Preto",
    state: "SP",
    deliveryDays: 15,
    processingHours: 8,
    postingDelayHours: 24,
    deliveryAttemptDays: [1],
    finalResult: "entregue",
    statusTemplate: "fast",
  });
  const [attemptCount, setAttemptCount] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editingTemplate, setEditingTemplate] = useState(false);
  const [draftEvents, setDraftEvents] = useState<string[]>([]);
  const [templateDrafts, setTemplateDrafts] = useState<Record<string, TemplateTiming>>({});
  const selectedTemplate = postage.statusTemplate || (postage.shippingType === "internacional" ? "international_complete" : "fast");
  const selectedTemplateData = statusTemplates.find((template) => template.id === selectedTemplate) || statusTemplates[0];
  const activeEvents = postage.statusEvents?.length ? postage.statusEvents : [...selectedTemplateData.events];
  const delayHours = postage.postingDelayHours ?? 24;
  const steps = activeEvents.length - 1;
  const offsets = activeEvents.map((_, index) => Math.round(index * postage.processingHours * 60 / steps));
  const intervals = postage.intervalMinutes ?? offsets.slice(1).map((end, i) => end - offsets[i]);
  const elapsed = [0];
  for (const minutes of intervals) elapsed.push(elapsed[elapsed.length - 1] + minutes);
  const duration = (minutes: number) => minutes < 60 ? minutes + " min" :
    Math.floor(minutes / 60) + "h" + (minutes % 60 ? String(minutes % 60).padStart(2, "0") : "");
  const selectTemplate = (template: typeof statusTemplates[number]) => {
    if (template.id === selectedTemplate) return;
    const { processingHours, deliveryDays, intervalMinutes, statusEvents } = postage;
    setTemplateDrafts(current => ({
      ...current, [selectedTemplate]: { processingHours, deliveryDays, intervalMinutes, statusEvents },
    }));
    const timing = templateDrafts[template.id] ?? {
      processingHours: template.processingHours,
      deliveryDays: template.deliveryDays,
      intervalMinutes: undefined,
      statusEvents: undefined,
    };
    setPostage(current => ({ ...current, ...timing, statusTemplate: template.id }));
    setEditingTemplate(false);
  };

  useEffect(() => {
    api.getPostage()
      .then(({ postage: settings }) => {
        setPostage(settings);
        setAttemptCount(settings.deliveryAttemptDays.length);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Falha ao carregar postagem"))
      .finally(() => setLoading(false));
  }, []);

  function readSettings(form: FormData): PostageSettings {
    return {
      carrier: postage.carrier,
      shippingType: String(form.get("shippingType")) as PostageSettings["shippingType"],
      city: String(form.get("city")),
      state: String(form.get("state")),
      deliveryDays: Number(form.get("deliveryDays")),
      postingDelayHours: Number(form.get("postingDelay")) * Number(form.get("delayUnit")),
      processingHours: postage.processingHours,
      intervalMinutes: postage.intervalMinutes,
      deliveryAttemptDays: form.getAll("attemptDays").map(Number),
      finalResult: String(form.get("finalResult")) as PostageSettings["finalResult"],
      statusTemplate: selectedTemplate as PostageSettings["statusTemplate"],
      statusEvents: activeEvents,
    };
  }

  function openPreview(button: HTMLButtonElement, view: PreviewPage, carrier = postage.carrier) {
    if (!button.form?.reportValidity()) return;
    const settings = { ...readSettings(new FormData(button.form)), carrier };
    setModal({
      title: carrier + " · " + previewPages[view],
      subtitle: selectedTemplateData.title + " · Simulação sem envio de e-mail ou cobrança.",
      icon: Truck,
      primaryLabel: "Fechar",
      children: <PostagePreview settings={settings} view={view} />,
    });
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      const payload = readSettings(form);
      const data = await api.savePostage(payload);
      setPostage(data.postage);
      await Swal.fire({
        icon: "success",
        title: "Configurações salvas com sucesso!",
        text: "As alterações serão aplicadas aos novos envios.",
        confirmButtonText: "OK",
        confirmButtonColor: "#6d28d9",
      });
    } catch (err) {
      await Swal.fire({
        icon: "error",
        title: "Não foi possível salvar",
        text: err instanceof Error ? err.message : "Tente novamente.",
        confirmButtonText: "Fechar",
        confirmButtonColor: "#6d28d9",
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="page">
        <PageHead title="Configuração de Postagem" subtitle="Carregando configurações de postagem..." />
      </div>
    );
  }

  return (
    <form className="page" onSubmit={handleSave}>
      <PageHead title="Configuração de Postagem" subtitle="As informações aparecerão exatamente como digitadas para seus clientes." />
      <div className="grid cols-2">
        <Card title="Transportadoras" subtitle="Selecione a transportadora disponível">
          <div className="grid cols-2">
            {([
              "Venice Logística",
              "RodoIpa Transportes",
              "Javlog",
            ] as const).map((carrier) => (
              <div className="carrier-card" key={carrier} style={postage.carrier === carrier ? { borderColor: "rgba(139, 92, 246, 0.42)" } : undefined}>
                <Truck size={24} color="#8B5CF6" />
                <h3>{carrier}</h3>
                <div className="button-row" style={{ marginTop: 12 }}>
                  {postage.carrier === carrier ? <span className="badge success">Ativo</span> : <span className="badge warning">Inativo</span>}
                  <button className="btn secondary" type="button" onClick={() => setPostage((current) => ({ ...current, carrier }))}>Selecionar</button>
                  <button type="button" className="btn soft" onClick={e => openPreview(e.currentTarget, "tracking", carrier)}>Preview</button>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Preview" subtitle={postage.carrier + " · Usa as configurações atuais, mesmo antes de salvar."}>
          <div className="button-row">
            <button className="btn soft" type="button" onClick={e => openPreview(e.currentTarget, "home")}>Página Inicial</button>
            <button className="btn soft" type="button" onClick={e => openPreview(e.currentTarget, "tracking")}>Página de Rastreio</button>
            <button className="btn soft" type="button" onClick={e => openPreview(e.currentTarget, "taxed")}>Pedido Taxado</button>
          </div>
        </Card>
      </div>
      <Card title="Tipo de Postagem" subtitle="Defina se os envios são nacionais ou internacionais">
        <div className="form-grid">
          <Field label="Selecione o tipo de envio" name="shippingType" value={postage.shippingType} as="select" options={[{ value: "nacional", label: "Nacional" }, { value: "internacional", label: "Internacional" }]} required />
        </div>
      </Card>
      <section className="template-section">
        <div className="template-heading"><h2>⚡ Templates Pré-configurados</h2></div>
        <div className="template-grid">
          {statusTemplates.map((template) => {
            const comingSoon = "comingSoon" in template && template.comingSoon;
            const active = selectedTemplate === template.id;
            const timing = active ? postage : templateDrafts[template.id];
            const events = timing?.statusEvents ?? template.events;
            const totalMinutes = timing?.intervalMinutes?.reduce((sum, value) => sum + value, 0)
              ?? (timing?.processingHours ?? template.processingHours) * 60;
            return (
              <article
                className={`template-card ${active ? "selected" : ""} ${comingSoon ? "disabled" : "selectable"}`}
                key={template.id}
                role={comingSoon ? undefined : "button"}
                tabIndex={comingSoon ? undefined : 0}
                aria-pressed={active}
                onClick={() => !comingSoon && selectTemplate(template)}
                onKeyDown={(event) => { if (!comingSoon && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); selectTemplate(template); } }}
              >
                {active && <span className="template-ribbon">ATIVO</span>}
                {comingSoon && <span className="template-ribbon muted">EM BREVE</span>}
                <div className="template-card-head">
                  <h3>{template.title}</h3>
                  <span className="template-count">{events.length} eventos</span>
                </div>
                <p>{template.description}</p>
                <p>Operação de {duration(totalMinutes)} · Entrega em {timing?.deliveryDays ?? template.deliveryDays} dias úteis</p>
                <div className="template-events">
                  {events.map((event, index) => <span key={`${template.id}-${index}`}>{event}{index === events.length - 1 && !comingSoon ? " ✓" : ""}</span>)}
                </div>
                {comingSoon ? (
                  <small className="template-note">◷ Disponível em breve</small>
                ) : active ? (
                  <div className="template-card-actions">
                    <small className="template-note active-note">⚡ Este é o seu fluxo atual</small>
                    <button type="button" className="template-edit" onClick={(event) => { event.stopPropagation(); setDraftEvents([...activeEvents]); setEditingTemplate(true); }}>Editar dinâmica</button>
                  </div>
                ) : (
                  <button type="button" className="template-apply" onClick={(event) => { event.stopPropagation(); selectTemplate(template); }}>Selecionar template</button>
                )}
              </article>
            );
          })}
        </div>
        {editingTemplate && (
          <div className="template-editor">
            <div className="template-editor-head">
              <div><h3>Editar dinâmica: {selectedTemplateData.title}</h3><p>Altere os nomes, a ordem e a quantidade de eventos. O último evento será tratado como resultado final.</p></div>
              <button type="button" className="btn soft" onClick={() => setEditingTemplate(false)}>Fechar</button>
            </div>
            <div className="template-editor-list">
              {draftEvents.map((event, index) => (
                <div className="template-editor-row" key={index}>
                  <span>{index + 1}</span>
                  <input value={event} onChange={(e) => setDraftEvents((current) => current.map((item, itemIndex) => itemIndex === index ? e.target.value : item))} aria-label={`Nome do evento ${index + 1}`} />
                  <button type="button" className="icon-btn" disabled={index === 0} onClick={() => setDraftEvents((current) => { const next = [...current]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })}>↑</button>
                  <button type="button" className="icon-btn" disabled={index === draftEvents.length - 1} onClick={() => setDraftEvents((current) => { const next = [...current]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; return next; })}>↓</button>
                  <button type="button" className="icon-btn danger" disabled={draftEvents.length <= 2} onClick={() => setDraftEvents((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
            <div className="template-editor-footer">
              <button type="button" className="btn secondary" disabled={draftEvents.length >= 30} onClick={() => setDraftEvents((current) => [...current, "Novo evento"])}><Plus size={15} />Adicionar evento</button>
              <button type="button" className="btn primary" disabled={draftEvents.some(event => !event.trim())} onClick={() => { setPostage((current) => ({ ...current, intervalMinutes: draftEvents.length === activeEvents.length ? current.intervalMinutes : undefined, statusEvents: draftEvents.map((event) => event.trim()) })); setEditingTemplate(false); }}><Save size={15} />Aplicar dinâmica</button>
            </div>
          </div>
        )}
      </section>
      <PostageBlock title="Delay para postagem" subtitle="Tempo de espera entre a criação do pedido e o envio do e-mail com o rastreamento e a nota fiscal.">
        <div className="postage-fields">
          <label>Aguardar
            <input name="postingDelay" type="number" min={0} step={1} required
              defaultValue={delayHours % 24 === 0 ? delayHours / 24 : delayHours} />
          </label>
          <label>Unidade de tempo
            <select name="delayUnit" defaultValue={delayHours % 24 === 0 ? "24" : "1"}>
              <option value="24">Dias</option>
              <option value="1">Horas</option>
            </select>
          </label>
        </div>
        <p className="postage-note">Use 0 para enviar imediatamente ou escolha um prazo de até 120 dias corridos. Os intervalos do template começam após essa espera. A configuração vale para novos pedidos.</p>
      </PostageBlock>
      <div className="postage-grid">
        <PostageBlock title="Origem do envio" subtitle="Localização informada ao cliente durante o rastreio.">
          <div className="postage-fields">
            <label>Cidade <span aria-hidden="true">*</span>
              <input name="city" defaultValue={postage.city} required />
            </label>
            <label>UF <span aria-hidden="true">*</span>
              <input name="state" defaultValue={postage.state} maxLength={2} pattern="[A-Za-z]{2}" required />
            </label>
          </div>
        </PostageBlock>
        <PostageBlock title="Tempo da operação" subtitle={selectedTemplateData.title + " · " + activeEvents.length + " etapas"}>
          <div className="postage-fields">
            <label>Dias úteis para entrega <span aria-hidden="true">*</span>
              <input name="deliveryDays" type="number" min={1} max={120} value={postage.deliveryDays || ""} required
                onChange={event => setPostage({ ...postage, deliveryDays: Number(event.target.value) })} />
              <small>Prazo estimado exibido ao cliente.</small>
            </label>
            <label>Duração total <span aria-hidden="true">*</span>
              <select value={postage.intervalMinutes ? "custom" : postage.processingHours}
                onChange={e => setPostage({ ...postage, processingHours: Number(e.target.value), intervalMinutes: undefined })}>
                {postage.intervalMinutes && <option disabled value="custom">{duration(elapsed[steps])} (personalizado)</option>}
                {[1, 2, 4, 8, 12, 24, 48, 96].map((hours) => <option key={hours} value={hours}>{hours} {hours === 1 ? "hora" : "horas"}</option>)}
              </select>
              <small>Escolha uma duração para redistribuir os intervalos.</small>
            </label>
          </div>
          {(postage.intervalMinutes || postage.processingHours !== selectedTemplateData.processingHours) && (
            <button type="button" className="btn soft" onClick={() => setPostage({
              ...postage, processingHours: selectedTemplateData.processingHours, intervalMinutes: undefined,
            })}>
              Usar duração padrão ({selectedTemplateData.processingHours}h)
            </button>
          )}
          <div className="operation-times" key={selectedTemplate}>
            <div><strong>Etapa</strong><strong>Intervalo (min)</strong><strong>Acumulado</strong></div>
            {activeEvents.map((label, index) => (
              <div key={index}>
                <span>{label}</span>
                {index === 0 ? <span>Após a espera</span> :
                  <input type="number" min={1} max={172800} required aria-label={`Minutos até ${label}`}
                    value={intervals[index - 1] || ""}
                    onChange={e => {
                      const next = [...intervals];
                      next[index - 1] = Number(e.target.value);
                      setPostage({ ...postage, intervalMinutes: next });
                    }} />}
                <span>{duration(elapsed[index])}</span>
              </div>
            ))}
          </div>
        </PostageBlock>
        <PostageBlock title="Tentativas de entrega" subtitle="Escolha quantas novas tentativas serão exibidas.">
          <div className="postage-options" role="group" aria-label="Quantidade de novas tentativas">
            {[
              ["Sem tentativa", "Finaliza na primeira falha"],
              ["1 tentativa", "Uma nova tentativa"],
              ["2 tentativas", "Duas novas tentativas"],
            ].map(([label, description], count) => (
              <label key={label}>
                <input type="radio" name="attemptCount" checked={attemptCount === count} onChange={() => setAttemptCount(count)} />
                <strong>{label}</strong>
                <small>{description}</small>
              </label>
            ))}
          </div>
          {attemptCount > 0 && (
            <div className="postage-attempts">
              {["Primeira tentativa", "Segunda tentativa"].slice(0, attemptCount).map((label, index) => (
                <label key={label}>
                  <span>{label}</span>
                  <input name="attemptDays" aria-label={`Intervalo em dias para a ${label.toLowerCase()}`} type="number" min={1} max={120} defaultValue={postage.deliveryAttemptDays[index] ?? 1} required />
                  <small>dias depois</small>
                </label>
              ))}
            </div>
          )}
        </PostageBlock>
        <PostageBlock title="Resultado Final da Entrega" subtitle="Como a última etapa aparece no rastreio e nos e-mails do cliente.">
          <div className="postage-options" role="group" aria-label="Resultado final">
            {[
              ["vizinho", "Recebido por Vizinho", "Mostra dados fictícios de um vizinho como recebedor na entrega."],
              ["destinatario", "Entregue ao Destinatário", "Exibe apenas “Pedido entregue ao destinatário”, sem dados de vizinho."],
              ["erro_operacional", "Pedido Não Entregue — Erro Operacional", "Etapa final vira uma ocorrência de falha, sem status de entregue."],
              ["retido_alfandega", "Objeto retido pela alfândega", "Exibe a retenção como simulação no rastreio e nos e-mails."],
            ].map(([value, label, description]) => (
              <label key={value}>
                <input type="radio" name="finalResult" value={value} defaultChecked={postage.finalResult === value || (value === "destinatario" && postage.finalResult === "entregue")} required />
                <strong>{label}</strong>
                <small>{description}</small>
                <span className="postage-credits">0 moedas</span>
              </label>
            ))}
          </div>
          <p className="postage-note">A opção escolhida será aplicada aos novos envios e aparecerá como a última etapa no rastreio e nos e-mails enviados ao cliente.</p>
        </PostageBlock>
      </div>
      {error && <p role="alert" className="metric-sub">{error}</p>}
      <div className="button-row">
        <button className="btn primary" type="submit" disabled={saving}>
          <Save size={16} />{saving ? "Salvando..." : "Salvar Configurações"}
        </button>
      </div>
      <SimulationModal modal={modal} onClose={() => setModal(null)} />
    </form>
  );
}

function TaxPage() {
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(true);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    api.getCustomsTestUrl().then(({ url }) => {
      if (!active) return;
      setDestination(url ?? "");
      setReady(true);
    }).catch(() => {
      if (active) setMessage("Erro ao carregar os dados. Recarregue a página.");
    }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  async function save(clear = false) {
    if (clear && !window.confirm("Remover a URL dos próximos avisos?")) return;
    setBusy(true);
    setMessage("");
    try {
      const { url } = await api.saveCustomsTestUrl(clear ? null : destination.trim());
      setDestination(url ?? "");
      setMessage(clear ? "URL removida." : "URL de testes salva.");
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Não foi possível salvar as alterações.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHead title="Simulação de retenção alfandegária" subtitle="Ao atingir o status de retenção, o destinatário recebe esta URL por e-mail com um aviso de simulação. Não há cobrança." />
      <Card title="URL de testes">
        <form onSubmit={event => { event.preventDefault(); void save(); }} onChange={() => setMessage("")}>
          <fieldset disabled={busy || !ready} style={{ border: 0, padding: 0, minWidth: 0 }}>
            <div className="field">
              <label htmlFor="destination">Endereço HTTPS de teste</label>
              <input id="destination" required maxLength={2048} type="url" placeholder="https://example.org/teste"
                value={destination} onChange={e => setDestination(e.target.value)} />
              <small>Use uma página de teste sem pagamento. Limpar a URL remove o link dos próximos avisos.</small>
            </div>
            <div className="button-row" style={{ marginTop: 16 }}>
              <button className="btn primary" type="submit"><Save size={16} />Salvar Configurações</button>
              <button className="btn secondary" type="button" onClick={() => void save(true)}><Trash2 size={16} />Limpar Dados</button>
            </div>
          </fieldset>
          <p role="status">{busy ? "Aguarde…" : message}</p>
        </form>
      </Card>
    </div>
  );
}

function WidgetPage() {
  const [settings, setSettings] = useState<WidgetSettings | null>(null);
  const [widgetId, setWidgetId] = useState<string | null>(null);
  const [trackingUrl, setTrackingUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const scriptUrl = widgetId
    ? new URL(`${API_URL.replace(/\/$/, "")}/widget/${encodeURIComponent(widgetId)}/script.js`, window.location.origin)
    : null;
  const embedCode = scriptUrl ? `<script async src="${scriptUrl}"></script>` : "";

  useEffect(() => {
    api.getWidget()
      .then(({ widget, trackingUrl }) => {
        setSettings(widget.settings);
        setWidgetId(widget.id);
        setTrackingUrl(trackingUrl);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Falha ao carregar o widget."))
      .finally(() => setLoading(false));
  }, []);

  async function saveWidget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    setSaving(true);
    setFeedback("");
    setError("");
    try {
      const data = await api.saveWidget(settings);
      setSettings(data.widget.settings);
      setWidgetId(data.widget.id);
      setTrackingUrl(data.trackingUrl);
      setFeedback("Configurações salvas.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar o widget.");
    } finally {
      setSaving(false);
    }
  }

  async function copyCode() {
    setError("");
    setFeedback("");
    try {
      await navigator.clipboard.writeText(embedCode);
      setFeedback("Código copiado.");
    } catch {
      setError("Selecione o script abaixo e copie manualmente.");
    }
  }

  return (
    <div className="page">
      <PageHead title="Widget de Rastreio" subtitle="Adicione a pesquisa por código de rastreio ao seu site." />
      {loading && <p role="status">Carregando configurações…</p>}
      {error && <p role="alert">{error}</p>}
      {feedback && <p role="status">{feedback}</p>}
      {settings && (
        <>
          <div className="grid cols-2">
            <Card title="Personalizar Widget">
              <form onSubmit={saveWidget}>
                <div className="form-grid">
                  {([
                    ["color", "Cor principal", 7],
                    ["title", "Título do widget", 100],
                    ["subtitle", "Subtítulo", 180],
                    ["buttonText", "Texto do botão", 60],
                    ["placeholder", "Placeholder do campo", 100],
                  ] as const).map(([key, label, maxLength]) => (
                    <label className={`field${key === "placeholder" ? " full" : ""}`} key={key}>
                      <span>{label}</span>
                      <input
                        type={key === "color" ? "color" : "text"}
                        value={settings[key]}
                        maxLength={maxLength}
                        required={key !== "subtitle"}
                        disabled={saving}
                        onChange={(event) => setSettings({ ...settings, [key]: event.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <div className="button-row" style={{ marginTop: 16 }}>
                  <button type="submit" className="btn primary" disabled={saving}>
                    <Save size={16} />{saving ? "Salvando…" : "Salvar Configurações"}
                  </button>
                </div>
              </form>
            </Card>
            <Card title="Prévia do Widget">
              <form
                className="widget-preview"
                onSubmit={(event) => {
                  event.preventDefault();
                  const code = String(new FormData(event.currentTarget).get("codigo") ?? "").trim().toUpperCase();
                  if (!code) return;
                  const url = new URL(trackingUrl);
                  url.searchParams.set("codigo", code);
                  window.open(url.toString(), "_blank", "noopener,noreferrer");
                }}
              >
                <PackageSearch size={30} color={settings.color} />
                <h3>{settings.title}</h3>
                {settings.subtitle && <p>{settings.subtitle}</p>}
                <label className="field" style={{ marginTop: 14 }}>
                  <span>Código de rastreio</span>
                  <input name="codigo" placeholder={settings.placeholder} required maxLength={80} pattern=".*\S.*" />
                </label>
                <button type="submit" className="btn secondary" style={{ marginTop: 12, borderColor: settings.color }}>
                  <Search size={16} />{settings.buttonText}
                </button>
              </form>
            </Card>
          </div>
          <Card
            title="Código de Incorporação"
            subtitle="Cole o script no HTML do seu site. No Shopify, use uma seção Liquid personalizado."
            right={embedCode && <button type="button" className="btn secondary" onClick={copyCode}><Copy size={16} />Copiar código</button>}
          >
            {embedCode ? (
              <textarea className="code-box" aria-label="Script do widget" readOnly rows={3} value={embedCode} style={{ width: "100%" }} />
            ) : (
              <p>Salve as configurações para gerar o script.</p>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function WhatsAppPage() {
  const [modal, setModal] = useState<ModalState | null>(null);
  const [connected, setConnected] = useState(false);
  const messages = [
    ["Código de Rastreamento", "Notifica quando o produto é postado", "Olá {nome}! Seu produto foi postado..."],
    ["Nota Fiscal Eletrônica", "Envia o PDF da nota fiscal", "Olá {nome}! Segue em anexo a nota fiscal..."],
    ["Taxa de Reenvio", "Notifica sobre pendência após prazo", "ATUALIZAÇÃO URGENTE - Pendência na transportadora..."],
  ];
  return (
    <div className="page">
      <PageHead
        title="Configurar WhatsApp"
        subtitle="Configure notificações automáticas via WhatsApp Z-API para seus clientes."
        action={<span className={`badge ${connected ? "success" : "danger"}`}>{connected ? "Conectado" : "Desconectado"}</span>}
      />
      <div className="grid cols-2">
        <Card title="Status da Conexão" subtitle="Gerencie sua conexão WhatsApp via Z-API">
          <div className="empty-state">
            {connected ? <CheckCircle2 size={40} /> : <WifiOff size={40} />}
            <strong>{connected ? "WhatsApp conectado" : "WhatsApp desconectado"}</strong>
            <p>{connected ? "Instância Z-API validada e pronta para testes." : "Configure suas credenciais Z-API para enviar mensagens automaticamente."}</p>
            <div className="button-row">
              <button
                className="btn primary"
                onClick={() =>
                  setModal({
                    title: "Conectar Z-API",
                    subtitle: "Simulação de leitura do QR Code e validação da instância.",
                    icon: Smartphone,
                    status: "success",
                    primaryLabel: "Conectar mock",
                    children: (
                      <div className="grid cols-2">
                        <MockQrCode />
                        <EventTimeline
                          items={[
                            "QR Code gerado pela instância Z-API.",
                            "Usuário escaneia pelo WhatsApp.",
                            "Webhook confirma conexão e libera disparos.",
                          ]}
                        />
                      </div>
                    ),
                  })
                }
              >
                <Smartphone size={16} />Conectar Z-API
              </button>
              <button
                className="btn secondary"
                onClick={() =>
                  setModal({
                    title: "Como funciona?",
                    subtitle: "Eventos automáticos enviados por WhatsApp.",
                    icon: AlertCircle,
                    children: (
                      <EventTimeline
                        items={[
                          "Pedido recebe código de rastreio.",
                          "Sistema envia mensagem personalizada ao cliente.",
                          "NFE e taxa de reenvio usam templates separados.",
                        ]}
                      />
                    ),
                  })
                }
              >
                <AlertCircle size={16} />Como Funciona?
              </button>
            </div>
          </div>
        </Card>
        <Card title="Teste de Mensagens" subtitle="Envie uma mensagem de teste para verificar a integração">
          <div className="field">
            <textarea placeholder="Digite uma mensagem para ver o preview" />
          </div>
          <button
            className="btn primary"
            disabled={!connected}
            onClick={() =>
              setModal({
                title: "Teste enviado",
                subtitle: "Mensagem mockada entregue ao cliente online.",
                icon: Send,
                status: "success",
                children: <p className="metric-sub">Cliente Online recebeu o template de rastreio com código JLSFQPN3E4BR.</p>,
              })
            }
          >
            <Send size={16} />{connected ? "Enviar teste" : "Conecte o WhatsApp para enviar testes"}
          </button>
        </Card>
      </div>
      <Card title="Configurar Notificações" subtitle="Escolha quais mensagens serão enviadas automaticamente">
        <div className="grid cols-3">
          {messages.map(([title, desc, sample]) => (
            <div className="message-card" key={title}>
              <MessageCircle size={24} color="#8B5CF6" />
              <h3>{title}</h3>
              <p>{desc}</p>
              <code className="code-box" style={{ marginTop: 12 }}>{sample}</code>
              <button
                className="btn secondary"
                style={{ marginTop: 12 }}
                onClick={() =>
                  setModal({
                    title: `Editar template: ${title}`,
                    subtitle: "Variáveis disponíveis: {nome}, {pedido}, {rastreio}, {link}.",
                    icon: MessageCircle,
                    primaryLabel: "Salvar template",
                    children: <Field label="Mensagem" value={sample} as="textarea" />,
                  })
                }
              >
                Editar Mensagem
              </button>
            </div>
          ))}
        </div>
        <div className="button-row" style={{ marginTop: 16 }}>
          <button
            className="btn primary"
            onClick={() => {
              setConnected(true);
              setModal({
                title: "Configurações salvas",
                subtitle: "WhatsApp foi marcado como conectado no mock.",
                icon: Save,
                status: "success",
                children: <EventTimeline items={["Templates revisados.", "Eventos automáticos ativados.", "Botão de teste liberado para envio."]} />,
              });
            }}
          >
            <Save size={16} />Salvar Configurações
          </button>
        </div>
      </Card>
      <SimulationModal
        modal={modal}
        onClose={() => {
          if (modal?.title === "Conectar Z-API") setConnected(true);
          setModal(null);
        }}
      />
    </div>
  );
}

function AdminPage() {
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [credits, setCredits] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      api.adminListUsers(search)
        .then((data) => {
          if (active) setUsers(data.users);
        })
        .catch((err) => {
          if (active) setError(err instanceof Error ? err.message : "Falha ao carregar usuários");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search]);

  const amount = Number(credits);
  const validAmount = Number.isInteger(amount) && amount >= 1 && amount <= 100000;

  function selectUser(user: AdminUser) {
    setSelected(user);
    setCredits("");
    setNote("");
    setError("");
    setSuccess("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !validAmount || saving) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const { balance } = await api.adminAddCredits(selected.id, amount, note);
      setUsers((current) => current.map((user) => (user.id === selected.id ? { ...user, balance } : user)));
      setSelected({ ...selected, balance });
      setSuccess(`${amount} créditos adicionados para ${selected.name}. Novo saldo: ${balance}.`);
      setCredits("");
      setNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao recarregar créditos");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <PageHead title="Recarga de créditos" subtitle="Encontre um usuário e adicione créditos manualmente na conta dele." />
      <div className="grid cols-2 admin-grid">
        <Card title="Usuários" subtitle={loading ? "Carregando..." : `${users.length} encontrado(s)`} right={<UsersRound color="#8B5CF6" />}>
          <div className="field">
            <label htmlFor="admin-search">Buscar por nome ou e-mail</label>
            <input
              id="admin-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ex.: loja@email.com"
            />
          </div>
          <div className="table-wrap admin-users">
            <table>
              <thead>
                <tr><th>Usuário</th><th>Saldo</th><th></th></tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className={selected?.id === user.id ? "is-selected" : ""}>
                    <td>
                      <strong>{user.name}</strong>
                      {user.isAdmin && <span className="badge success admin-tag">admin</span>}
                      <div className="metric-sub">{user.email}</div>
                    </td>
                    <td><span className="badge success">{user.balance}</span></td>
                    <td>
                      <button type="button" className="btn secondary" onClick={() => selectUser(user)}>
                        <Plus size={15} />Recarregar
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && users.length === 0 && (
                  <tr><td colSpan={3} className="metric-sub">Nenhum usuário encontrado.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card
          title="Adicionar créditos"
          subtitle={selected ? `${selected.name} · ${selected.email}` : "Selecione um usuário na lista ao lado."}
          right={<WalletCards color="#8B5CF6" />}
        >
          {success && (
            <div className="form-success" role="status" aria-live="polite">
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>{success}</span>
            </div>
          )}
          {error && (
            <div className="form-error" role="alert" aria-live="assertive">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
          {selected ? (
            <form className="admin-credit-form" onSubmit={handleSubmit}>
              <p className="metric-sub">Saldo atual: <strong>{selected.balance} créditos</strong></p>
              <div className="field">
                <label htmlFor="admin-credits">Quantidade de créditos</label>
                <input
                  id="admin-credits"
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  required
                  value={credits}
                  onChange={(event) => setCredits(event.target.value)}
                  placeholder="ex.: 100"
                />
              </div>
              <div className="admin-quick">
                {[10, 50, 100, 500].map((value) => (
                  <button type="button" className="btn secondary" key={value} onClick={() => setCredits(String(value))}>
                    +{value}
                  </button>
                ))}
              </div>
              <div className="field">
                <label htmlFor="admin-note">Observação (aparece no histórico do usuário)</label>
                <input
                  id="admin-note"
                  maxLength={140}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="ex.: Bônus de boas-vindas"
                />
              </div>
              <button className="btn primary" type="submit" disabled={!validAmount || saving}>
                <CreditCard size={16} />
                {saving ? "Adicionando..." : validAmount ? `Adicionar ${amount} créditos` : "Adicionar créditos"}
              </button>
            </form>
          ) : (
            <p className="metric-sub">Nenhum usuário selecionado.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

const statusLabels: Record<UserStatus, string> = { pending: "Pendente", active: "Ativo", blocked: "Bloqueado" };
const statusBadge: Record<UserStatus, string> = { pending: "warning", active: "success", blocked: "danger" };
const statusTabs: Array<{ value: UserStatus | ""; label: string }> = [
  { value: "pending", label: "Pendentes" },
  { value: "active", label: "Ativos" },
  { value: "blocked", label: "Bloqueados" },
  { value: "", label: "Todos" },
];

function formatDateTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function AdminUsersPage() {
  const { user: me } = useAuth();
  const [tab, setTab] = useState<UserStatus | "">("pending");
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [counts, setCounts] = useState<UserStatusCounts>({ pending: 0, active: 0, blocked: 0 });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      api.adminListUsers(search, tab)
        .then((data) => {
          if (!active) return;
          setUsers(data.users);
          setCounts(data.counts);
        })
        .catch((err) => {
          if (active) setError(err instanceof Error ? err.message : "Falha ao carregar usuários");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, tab]);

  async function changeStatus(target: AdminUser, status: "active" | "blocked") {
    if (status === "blocked" && !window.confirm(`Bloquear ${target.name} (${target.email})? A pessoa perde o acesso imediatamente.`)) return;
    setBusyId(target.id);
    setError("");
    setSuccess("");
    try {
      const data = await api.adminSetUserStatus(target.id, status);
      setCounts(data.counts);
      setUsers((current) => (tab && data.user.status !== tab
        ? current.filter((item) => item.id !== target.id)
        : current.map((item) => (item.id === target.id ? data.user : item))));
      const verb = status === "blocked" ? "bloqueado" : target.status === "pending" ? "aprovado" : "desbloqueado";
      setSuccess(`${target.name} foi ${verb}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao atualizar usuário");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="page">
      <PageHead title="Aprovação de usuários" subtitle="Aprove novos cadastros e bloqueie ou desbloqueie o acesso de contas existentes." />
      <div className="grid cols-3">
        <Metric label="Aguardando aprovação" value={String(counts.pending)} icon={Clock3} />
        <Metric label="Contas ativas" value={String(counts.active)} icon={UserCheck} />
        <Metric label="Contas bloqueadas" value={String(counts.blocked)} icon={Ban} />
      </div>
      <Card title="Usuários" subtitle={loading ? "Carregando..." : `${users.length} encontrado(s)`} right={<UsersRound color="#8B5CF6" />}>
        <div className="admin-toolbar">
          <div className="admin-tabs" role="tablist" aria-label="Filtrar por status">
            {statusTabs.map((item) => (
              <button
                key={item.value || "all"}
                type="button"
                role="tab"
                aria-selected={tab === item.value}
                className={`admin-tab ${tab === item.value ? "active" : ""}`}
                onClick={() => setTab(item.value)}
              >
                {item.label}
                {item.value && <span className="admin-tab-count">{counts[item.value]}</span>}
              </button>
            ))}
          </div>
          <div className="field admin-search">
            <input
              type="search"
              aria-label="Buscar por nome ou e-mail"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nome ou e-mail"
            />
          </div>
        </div>
        {success && (
          <div className="form-success" role="status" aria-live="polite">
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>{success}</span>
          </div>
        )}
        {error && (
          <div className="form-error" role="alert" aria-live="assertive">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <div className="table-wrap admin-users">
          <table>
            <thead>
              <tr><th>Usuário</th><th>Cadastro</th><th>Status</th><th>Ações</th></tr>
            </thead>
            <tbody>
              {users.map((item) => {
                const isSelf = item.id === me?.id;
                const busy = busyId === item.id;
                return (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                      {item.isAdmin && <span className="badge success admin-tag">admin</span>}
                      <div className="metric-sub">{item.email}</div>
                    </td>
                    <td>{formatDateTime(item.createdAt)}</td>
                    <td><span className={`badge ${statusBadge[item.status]}`}>{statusLabels[item.status]}</span></td>
                    <td>
                      <div className="admin-actions">
                        {item.status !== "active" && (
                          <button type="button" className="btn primary" disabled={busy || isSelf} onClick={() => changeStatus(item, "active")}>
                            <UserCheck size={15} />{item.status === "pending" ? "Aprovar" : "Desbloquear"}
                          </button>
                        )}
                        {item.status !== "blocked" && !item.isAdmin && (
                          <button type="button" className="btn secondary danger-text" disabled={busy || isSelf} onClick={() => changeStatus(item, "blocked")}>
                            <Ban size={15} />Bloquear
                          </button>
                        )}
                        {(isSelf || (item.isAdmin && item.status === "active")) && <span className="metric-sub">—</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loading && users.length === 0 && (
                <tr><td colSpan={4} className="metric-sub">Nenhum usuário nesta lista.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (ready && user && !user.isAdmin) return <Navigate to="/dashboard" replace />;
  return <RequireAuth>{children}</RequireAuth>;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="login-page"><p className="metric-sub">Carregando...</p></div>;
  if (!user) return <Navigate to="/" replace />;
  return <Shell>{children}</Shell>;
}

function GuestOrHome() {
  const { user, ready } = useAuth();
  if (!ready) return null;
  return <Navigate to={user ? "/dashboard" : "/"} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/cadastrar/:code" element={<LoginPage />} />
        <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
        <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
        <Route path="/indique" element={<RequireAuth><AffiliatePage /></RequireAuth>} />
        <Route path="/novarecarga" element={<RequireAuth><RechargePage /></RequireAuth>} />
        <Route path="/extract" element={<RequireAuth><HistoryPage /></RequireAuth>} />
        <Route path="/envios" element={<RequireAuth><ShipmentsPage /></RequireAuth>} />
        <Route path="/pedidos-manuais" element={<RequireAuth><ManualOrdersPage /></RequireAuth>} />
        <Route path="/integracoes" element={<RequireAuth><IntegrationsPage /></RequireAuth>} />
        <Route path="/dados-nf" element={<RequireAuth><InvoicePage /></RequireAuth>} />
        <Route path="/postagem" element={<RequireAuth><PostagePage /></RequireAuth>} />
        <Route path="/taxacao" element={<RequireAuth><TaxPage /></RequireAuth>} />
        <Route path="/widget-config" element={<RequireAuth><WidgetPage /></RequireAuth>} />
        <Route path="/zapi/config" element={<RequireAuth><WhatsAppPage /></RequireAuth>} />
        <Route path="/admin" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
        <Route path="/admin/usuarios" element={<RequireAdmin><AdminUsersPage /></RequireAdmin>} />
        <Route path="*" element={<GuestOrHome />} />
      </Routes>
    </AuthProvider>
  );
}

import { canAny, type PermissionKey, type PermissionMap } from "@/domain/permissions";

export type NavIcon =
  | "home"
  | "leads"
  | "prospector"
  | "funnel"
  | "cadence"
  | "clients"
  | "contracts"
  | "calendar"
  | "tasks"
  | "finance-company"
  | "finance-personal"
  | "dashboard"
  | "ads"
  | "reports"
  | "inbox"
  | "escala"
  | "settings";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  /** Basta ter uma destas permissões para ver o item. */
  anyOf?: PermissionKey[];
  /** Só para a conta dona da plataforma (private.workspace_creators). */
  platformOwner?: boolean;
  /** Aparece na barra inferior do celular. */
  mobile?: boolean;
};

export type NavGroup = { label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Trabalho",
    items: [
      { href: "/inicio", label: "Início", icon: "home", mobile: true },
      { href: "/tarefas", label: "Tarefas", icon: "tasks", anyOf: ["tasks.read"], mobile: true },
      { href: "/agenda", label: "Agenda", icon: "calendar", anyOf: ["calendar.read"], mobile: true },
      { href: "/conteudo", label: "Conteúdo", icon: "ads", anyOf: ["content.read"] },
      { href: "/anuncios", label: "Anúncios", icon: "ads", anyOf: ["ads.read"] },
      { href: "/relatorios", label: "Alertas e relatórios", icon: "reports", anyOf: ["ads.read"] },
      { href: "/escala", label: "Escala", icon: "escala", anyOf: ["escala.read"] },
    ],
  },
  {
    label: "Comercial",
    items: [
      { href: "/crm/leads", label: "Leads", icon: "leads", anyOf: ["crm.leads.read"], mobile: true },
      { href: "/crm/funil", label: "Funil", icon: "funnel", anyOf: ["crm.leads.read"] },
      { href: "/crm/prospectador", label: "Prospectador", icon: "prospector", anyOf: ["crm.leads.import"], platformOwner: true },
      { href: "/atendimento", label: "Atendimento", icon: "inbox", anyOf: ["inbox.read"] },
      { href: "/crm/cadencias", label: "Cadências", icon: "cadence", anyOf: ["crm.cadences.read"] },
      { href: "/clientes", label: "Clientes", icon: "clients", anyOf: ["clients.read"] },
      { href: "/contratos", label: "Contratos", icon: "contracts", anyOf: ["contracts.read"] },
    ],
  },
  {
    label: "Financeiro",
    items: [
      { href: "/financeiro/empresa", label: "Empresa", icon: "finance-company", anyOf: ["finance.company.read"] },
      { href: "/financeiro/pessoal", label: "Pessoal", icon: "finance-personal", anyOf: ["finance.personal.manage"] },
    ],
  },
  {
    label: "Análise",
    items: [
      {
        href: "/dashboards",
        label: "Dashboards",
        icon: "dashboard",
        anyOf: ["dashboards.commercial", "dashboards.financial"],
      },
    ],
  },
];

/** Menu que a pessoa vê (o mesmo cálculo do layout e da pré-visualização "Ver como"). */
export function visibleNavGroups(permissions: PermissionMap, platformOwner: boolean): NavGroup[] {
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => (!i.anyOf || canAny(permissions, i.anyOf)) && (!i.platformOwner || platformOwner)),
  })).filter((g) => g.items.length > 0);
}

export const SETTINGS_ITEM: NavItem ={ href: "/configuracoes", label: "Configurações", icon: "settings" };

/** Páginas de Configurações; sem perm = todo usuário (perfil, notificações, integrações pessoais). */
export const SETTINGS_PAGES: { href: string; label: string; perm?: PermissionKey }[] = [
  { href: "/configuracoes/perfil", label: "Meu perfil" },
  { href: "/configuracoes/notificacoes", label: "Notificações" },
  { href: "/configuracoes/geral", label: "Empresa", perm: "admin.settings" },
  { href: "/configuracoes/usuarios", label: "Usuários", perm: "admin.users" },
  { href: "/configuracoes/papeis", label: "Papéis e permissões", perm: "admin.roles" },
  { href: "/configuracoes/squads", label: "Squads", perm: "admin.users" },
  { href: "/configuracoes/etiquetas", label: "Etiquetas", perm: "tags.manage" },
  { href: "/configuracoes/avaliacoes", label: "Avaliações", perm: "crm.leads.read" },
  { href: "/configuracoes/integracoes", label: "Integrações" },
  { href: "/configuracoes/auditoria", label: "Auditoria", perm: "admin.audit" },
  { href: "/configuracoes/manutencao", label: "Manutenção", perm: "admin.settings" },
];

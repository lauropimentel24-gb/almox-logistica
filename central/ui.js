import {
  PackagePlus,
  PackageMinus,
  ArrowLeftRight,
  ClipboardList,
  LayoutDashboard,
  Boxes,
  ScanLine,
  Warehouse,
  CalendarDays,
  HardHat,
  ChartColumn,
  Settings,
  LogOut,
  Menu,
  RefreshCw,
  Plus,
  Search,
  ChevronRight,
  FileText,
  Clock,
  Box,
  ClipboardCheck,
  Truck,
  X,
} from 'lucide';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { zipSync, strToU8 } from 'fflate';
import * as vault from './offline';
const $ = (s) => document.querySelector(s),
  app = $('#app'),
  dialog = $('dialog');
const h = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const ico = (i) =>
  i
    ? '<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
      i
        .map(
          ([t, v]) =>
            '<' +
            t +
            ' ' +
            Object.entries(v)
              .map(([k, x]) => k + '="' + h(x) + '"')
              .join(' ') +
            '/>',
        )
        .join('') +
      '</svg>'
    : '';
const btn = (t, action, i, cls = '') =>
  '<button type="button" class="' + cls + '" data-act="' + h(action) + '">' + ico(i) + h(t) + '</button>';
const add = (t, a) => btn(t, 'form:' + a, Plus, 'primary');
const tag = (v, w = false) => '<span class="tag ' + (w ? 'warn' : '') + '">' + h(v) + '</span>';
const num = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const money = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dt = (v) =>
  v
    ? new Date(v).toLocaleString('pt-BR', {
        timeZone: 'America/Fortaleza',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '—';
const br = (v) => (v ? v.split('-').reverse().join('/') : '—');
const empty = '<p class="empty">Nenhum registro por aqui.</p>';
const table = (headers, rows) =>
  rows.length
    ? '<div class="scroll"><table><thead><tr>' +
      headers.map((x) => '<th>' + h(x) + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows.map((r) => '<tr>' + r.map((v) => '<td>' + h(v) + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div>'
    : empty;
const stats = (rows) =>
  '<div class="grid">' +
  rows
    .map(
      ([label, n]) => '<div class="stat"><small>' + h(label) + '</small><strong>' + h(n) + '</strong></div>',
    )
    .join('') +
  '</div>';
const tools = (...a) => '<div class="tools">' + a.filter(Boolean).join('') + '</div>';
const panel = (title, body) => '<section class="panel"><h3>' + h(title) + '</h3>' + body + '</section>';
const card = (title, sub, status, body = '', buttons = '') =>
  '<article><div class="bar"><b>' +
  h(title) +
  '</b>' +
  status +
  '</div><small>' +
  h(sub) +
  '</small>' +
  body +
  buttons +
  '</article>';
const brand = '<div class="brand"><img alt="" src="/icon.svg">Almox <span>CENTRAL</span></div>';
let D,
  page = 'home',
  filter = '',
  online = true,
  queue = [],
  until,
  reader,
  timer,
  busy = false,
  credentials,
  selected = '',
  dataReport,
  logged = false;
const can = (a) => D.actions.includes(a);
const mat = (id) => D.mats.find((x) => x.id === id);
const loc = (id) => D.locations?.find((x) => x.id === id)?.code || '—';
const avail = (m) => Math.round((m.usable - m.held) * 1000) / 1000;
const low = () => D.mats.filter((m) => avail(m) <= m.min_stock);
const match = (...s) => s.join(' ').toLowerCase().includes(filter.toLowerCase().trim());
const notify = (t) => {
  clearTimeout(timer);
  $('#msg').textContent = t;
  timer = setTimeout(() => ($('#msg').textContent = ''), 5000);
};
async function api(a, p = {}, meta = {}) {
  const res = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ a, p, actor: D?.user?.login, ...meta }),
    signal: AbortSignal.timeout(15000),
  });
  const x = await res.json();
  if (!res.ok) throw Object.assign(Error(x.error), { status: res.status });
  return x;
}
function login(message = '') {
  logged = false;
  dialog.close();
  app.innerHTML =
    '<div class="cover"><form class="login">' +
    brand +
    '<h1>Entrar no almoxarifado</h1><small>Use a conta da sua empresa.</small>' +
    field('org', 'Empresa', 'text', credentials?.org || '') +
    field('login', 'Usuário', 'text', credentials?.login || '') +
    field('password', 'Senha', 'password') +
    '<div class="error"></div><button class="primary">Entrar ' +
    ico(ChevronRight) +
    '</button><small>Em aparelho compartilhado, saia ao fim do turno.</small></form></div>';
  $('.error').textContent = message;
  $('form').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    f.querySelector('button').disabled = true;
    try {
      const p = Object.fromEntries(new FormData(f));
      p.org = p.org.trim().toLowerCase();
      p.login = p.login.trim().toLowerCase();
      p.password = p.password.trim();
      credentials = { org: p.org, login: p.login };
      await vault.unlock(p);
      let cached;
      try {
        cached = await vault.read();
      } catch {
        throw Error('Senha incorreta para o arquivo local.');
      }
      try {
        await api('login', p);
        D = await api('state');
        online = true;
        until = Date.now() + 8 * 3600000;
      } catch (err) {
        if (err.status || !cached || cached.until < Date.now()) throw err;
        online = false;
        D = cached.state;
        until = cached.until;
      }
      queue = cached?.queue || [];
      if (queue.length && cached.state.instance !== D.instance)
        throw Error('Base trocada. Pendências locais preservadas para revisão.');
      await persist();
      logged = true;
      go(queue.length ? 'sync' : 'home');
    } catch (err) {
      $('.error').textContent = err.message || 'Verifique a conexão.';
      f.querySelector('button').disabled = false;
    }
  };
}
const persist = () => vault.save(D, queue, until);
async function refresh() {
  const fresh = await api('state');
  if (fresh.org !== D.org || fresh.user.login !== D.user.login || fresh.instance !== D.instance)
    throw Object.assign(Error('Sessão alterada. Entre novamente.'), { status: 401 });
  D = fresh;
  online = true;
  await persist();
}
const offlineAllowed = ['receive', 'transfer', 'request', 'issue', 'giveback', 'serve'];
async function post(a, p) {
  const entry = {
    a,
    p,
    token: crypto.randomUUID(),
    instance: D.instance,
    actor: D.user.login,
    time: Date.now(),
  };
  const canQueue = offlineAllowed.includes(a);
  if (canQueue) {
    queue.push(entry);
    try {
      await persist();
    } catch (err) {
      queue.pop();
      throw err;
    }
  }
  if ((!online || queue.length > (canQueue ? 1 : 0)) && !canQueue)
    throw Error('Conecte e sincronize antes de continuar.');
  if (!online || queue.length > 1) return false;
  try {
    await api(a, p, entry);
  } catch (err) {
    if (canQueue && !err.status) {
      online = false;
      return false;
    }
    if (canQueue) {
      queue.pop();
      await persist();
    }
    throw err;
  }
  if (canQueue) {
    queue.pop();
    await persist();
  }
  try {
    await refresh();
  } catch {
    online = false;
  }
  return true;
}
async function sync() {
  await refresh();
  while (queue.length) {
    const x = queue[0];
    await api(x.a, x.p, x);
    queue.shift();
    await persist();
  }
  await refresh();
  render();
  notify('Sincronização concluída.');
}
const links = () => [
  ['home', 'Início', LayoutDashboard],
  ['stock', 'Materiais', Boxes],
  ['orders', 'Pedidos', ClipboardList],
  ...(D.lots
    ? [
        ['receive', 'Recebimentos', Truck],
        ...(can('issue') ? [['issues', 'Entregas e EPIs', HardHat]] : []),
        ['inventory', 'Inventário', ClipboardCheck],
        ['agenda', 'Agenda de docas', CalendarDays],
        ['map', 'Armazém 3D', Box],
        ['history', 'Histórico', Clock],
        ['settings', 'Cadastros', Settings],
      ]
    : []),
  ...(D.dashboard
    ? [
        ['reports', 'Indicadores', ChartColumn],
        ['audit', 'Auditoria', FileText],
      ]
    : []),
  ['sync', 'Sincronização', RefreshCw],
];
function go(to) {
  page = to;
  filter = '';
  render();
  window.scrollTo(0, 0);
}
function render() {
  if (!logged) return;
  const nav = links();
  app.innerHTML =
    '<aside>' +
    brand +
    '<nav>' +
    nav.map(([k, t, i]) => btn(t, 'go:' + k, i, page === k ? 'active' : '')).join('') +
    '</nav><small>' +
    h(D.user.login) +
    ' · ' +
    h(D.user.role) +
    '</small>' +
    btn('Sair', 'logout', LogOut) +
    '</aside><main><header>' +
    btn('Menu', 'menu', Menu, 'mobile') +
    '<div><b>' +
    h(D.org) +
    '</b> ' +
    (D.demo ? tag('Demo', true) : '') +
    '<small>' +
    br(D.day) +
    ' · ' +
    h(D.user.role) +
    '</small></div>' +
    btn(online ? (queue.length ? queue.length + ' na fila' : 'Atualizar') : 'Offline', 'refresh', RefreshCw) +
    '</header>' +
    (!online || queue.length
      ? '<div class="notice">Saldo da última consulta. ' +
        queue.length +
        ' lançamento(s) sem confirmação. ' +
        btn('Revisar', 'go:sync') +
        '</div>'
      : '') +
    '<h1>' +
    h(page === 'home' ? 'Olá, ' + D.user.login : nav.find((x) => x[0] === page)?.[1]) +
    '</h1>' +
    (['stock', 'history', 'issues', 'agenda', 'receive', 'audit', 'orders'].includes(page)
      ? tools(
          '<input class="search" aria-label="Pesquisar" placeholder="Pesquisar..." value="' +
            h(filter) +
            '">',
          btn('Ler código', 'scan', ScanLine),
        )
      : '') +
    '<div id="body"></div></main>';
  if ($('.search'))
    $('.search').oninput = (e) => {
      filter = e.target.value;
      body();
    };
  body();
}
function body() {
  $('#body').innerHTML = {
    home,
    stock,
    orders,
    receive,
    issues,
    inventory,
    agenda,
    map,
    history,
    settings,
    reports,
    audit,
    sync: pending,
  }[page]();
  if (page === 'map') drawMap();
}
function home() {
  const urgent = low().length,
    pending = D.requests.filter((x) => ['PENDENTE', 'APROVADA'].includes(x.status)).length;
  const tasks = [
    ['receive', 'Chegou material', 'Conferir nota fiscal', PackagePlus],
    ['issue', 'Retirar material', 'Consumo, EPI ou empréstimo', PackageMinus],
    ['', 'Procurar material', 'Consultar saldo e posição', Search, 'go:stock'],
    ['request', 'Pedir material', 'Abrir requisição', ClipboardList],
    ['transfer', 'Transferir', 'Mover entre posições', ArrowLeftRight],
    ['count', 'Contar estoque', 'Conferência por endereço', ClipboardCheck, 'go:inventory'],
    ['schedule', 'Agenda de docas', 'Acompanhar caminhões', CalendarDays, 'go:agenda'],
    ['issue', 'Devolver material', 'Ver entregas e prazos', HardHat, 'go:issues'],
    ['count', 'Armazém 3D', 'Localizar posições', Warehouse, 'go:map'],
  ];
  return (
    (!D.mats.length && can('material')
      ? panel(
          'Comece pelo cadastro',
          '<p>Crie um endereço, cadastre o material e o fornecedor. Depois confira a primeira nota.</p>' +
            tools(
              add('1. Endereço', 'location'),
              add('2. Material', 'material'),
              add('3. Fornecedor', 'vendor'),
            ),
        )
      : '') +
    stats([
      ['Materiais', D.mats.length],
      ['Para repor', urgent],
      ['Pedidos em aberto', pending],
      ...(D.lots ? [['Avariados em análise', D.receipts.filter((x) => x.pending).length]] : []),
    ]) +
    '<h2>O que você precisa fazer?</h2><div class="grid">' +
    tasks
      .filter(([a]) => !a || can(a))
      .map(
        ([a, t, s, i, act]) =>
          '<button class="task" data-act="' +
          (act || 'form:' + a) +
          '">' +
          ico(i) +
          '<div>' +
          t +
          '<small>' +
          s +
          '</small></div></button>',
      )
      .join('') +
    '</div>' +
    panel(
      'Reposição prioritária',
      table(
        ['Material', 'Disponível', 'Mínimo'],
        low()
          .sort((a, b) => avail(a) - avail(b))
          .slice(0, 6)
          .map((m) => [m.name, num(avail(m)) + ' ' + m.unit, m.min_stock]),
      ),
    ) +
    (D.lots
      ? panel(
          'Atenção ao vencimento',
          table(
            ['Material', 'Lote', 'Validade', 'Local'],
            D.lots
              .filter((x) => x.expiry && Date.parse(x.expiry) - Date.parse(D.day) <= 30 * 86400000)
              .map((x) => [mat(x.mat).name, x.batch, br(x.expiry), loc(x.loc)]),
          ),
        )
      : '')
  );
}
function stock() {
  return (
    (can('material')
      ? tools(
          add('Material', 'material'),
          add('Endereço', 'location'),
          can('adjust') && add('Ajuste por lote', 'adjust'),
        )
      : '') +
    (D.mats
      .filter((m) => match(m.sku, m.name, m.barcode, m.category, m.location_code))
      .map((m) => {
        const lots = ordered(m);
        return card(
          m.name,
          m.sku + ' · ' + m.category + ' · padrão ' + (m.location_code || '—'),
          tag(num(avail(m)) + ' ' + m.unit + ' disponíveis', avail(m) <= m.min_stock),
          '<p>Físico ' +
            num(m.quantity) +
            ' · Reservado ' +
            num(m.held) +
            ' · Mín. ' +
            num(m.min_stock) +
            ' · Máx. ' +
            num(m.max_stock) +
            '</p>' +
            (D.lots
              ? '<details><summary>Posições e lotes · ' +
                m.rotation +
                '</summary>' +
                table(
                  ['Endereço', 'Lote', 'Validade', 'Saldo'],
                  lots.map((x) => [loc(x.loc), x.batch, br(x.expiry), num(x.qty)]),
                ) +
                '</details>'
              : ''),
          tools(
            can('receive') && btn('Entrada', 'form:receive:' + m.id),
            can('issue') && btn('Saída', 'form:issue:' + m.id),
            btn('Pedir', 'form:request:' + m.id),
            D.lots && btn('Ver 3D', 'map:' + m.id),
            can('plan') && btn('Reposição', 'form:plan:' + m.id),
          ),
        );
      })
      .join('') || empty)
  );
}
function ordered(m) {
  return (D.lots || [])
    .filter((x) => x.mat === m.id)
    .sort(
      (x, y) =>
        (m.rotation === 'FEFO' ? (x.expiry || '9999').localeCompare(y.expiry || '9999') : 0) ||
        x.entered.localeCompare(y.entered),
    );
}
function orders() {
  return (
    tools(add('Novo pedido', 'request')) +
    (D.requests
      .filter((x) =>
        match(
          x.number,
          x.requester,
          x.department,
          x.status,
          ...x.items.map((i) => i.material_sku + ' ' + i.material_name),
        ),
      )
      .map((x) => {
        const open = x.status === 'APROVADA',
          wait = x.status === 'PENDENTE';
        return card(
          'Pedido ' + x.number + ' · ' + x.department,
          x.requester + ' · ' + x.priority + ' · ' + dt(x.created_at) + ' · ' + (x.notes || ''),
          tag(open && x.items.some((i) => i.qty_served) ? 'PARCIAL' : x.status, open || wait),
          x.items
            .map(
              (i) =>
                '<p>' +
                h(i.material_name) +
                ' · ' +
                num(i.qty_served) +
                ' / ' +
                num(i.qty_requested) +
                ' ' +
                h(i.unit) +
                ' · reserva ' +
                num(i.held) +
                ' ' +
                (open && can('serve') && i.qty_requested > i.qty_served
                  ? btn('Separar e entregar', 'form:serve:' + i.id, PackageMinus, 'primary')
                  : '') +
                '</p>',
            )
            .join(''),
          tools(
            wait && can('approve') && btn('Aprovar e reservar', 'do:approve:' + x.id),
            open && can('reserve') && btn('Atualizar reserva', 'do:reserve:' + x.id),
            (open || wait) && can('cancel') && btn('Cancelar saldo pendente', 'do:cancel:' + x.id),
          ),
        );
      })
      .join('') || empty)
  );
}
function receive() {
  return (
    tools(add('Conferir NF', 'receive'), add('Fornecedor', 'vendor')) +
    (D.receipts
      .filter((x) => match(x.vendor, x.doc, x.batch, mat(x.mat).sku, mat(x.mat).name))
      .map((x) =>
        card(
          x.doc + ' · ' + mat(x.mat).name,
          x.vendor + ' · ' + dt(x.stamp) + ' · ' + loc(x.loc) + ' · lote ' + x.batch,
          tag(x.pending ? 'Segregado ' + num(x.pending) : 'Conferido', !!x.pending),
          '<p>NF ' +
            num(x.expected) +
            ' · Recebido ' +
            num(x.actual) +
            ' · Avaria ' +
            num(x.damaged) +
            ' · Diferença ' +
            num(x.actual - x.expected) +
            '</p>' +
            h(x.note),
          tools(
            x.pending > 0 && can('resolve') && btn('Tratar avaria', 'form:resolve:' + x.id),
            x.photo > 0 && btn('Ver foto', 'photo:' + x.id),
          ),
        ),
      )
      .join('') || empty)
  );
}
function issues() {
  if (!can('issue')) return '<p>Consulte o almoxarife responsável pelas entregas.</p>';
  return (
    tools(add('Registrar retirada', 'issue'), btn('Imprimir ficha filtrada', 'print', FileText)) +
    (D.issues
      .filter((x) => match(x.worker, x.badge, x.kind, x.os, x.dept, mat(x.mat).sku, mat(x.mat).name))
      .map((x) =>
        card(
          x.worker + ' · ' + x.badge,
          x.dept + ' · ' + x.os + ' · ' + dt(x.stamp) + ' · ' + x.actor,
          tag(
            x.kind + (x.due && x.remaining ? ' · ' + (x.due < D.day ? 'Atraso ' : 'Até ') + br(x.due) : ''),
            x.remaining && x.due && x.due < D.day,
          ),
          '<p>' +
            h(mat(x.mat).name) +
            ' · ' +
            num(x.qty) +
            ' ' +
            h(mat(x.mat).unit) +
            ' · devolvido ' +
            num(x.qty - x.remaining) +
            '</p>' +
            h([x.ca && 'CA ' + x.ca, x.size, x.reason, x.equipment, x.condition].filter(Boolean).join(' · ')),
          tools(
            x.remaining > 0 && btn('Devolver', 'form:giveback:' + x.id),
            btn('Assinatura', 'signed:' + x.id),
            btn('Ficha individual', 'proofprint:' + x.id),
          ),
        ),
      )
      .join('') || empty)
  );
}
function inventory() {
  return (
    tools(add('Abrir inventário', 'start')) +
    D.counts
      .map((c) =>
        card(
          c.name,
          dt(c.created_at) +
            ' · ' +
            c.counted_items +
            '/' +
            c.total +
            ' contados · ' +
            c.divergent +
            ' divergências',
          tag(c.status),
          c.items
            .map(
              (i) =>
                '<div class="bar panel"><div>' +
                h(i.location_code) +
                ' · ' +
                h(i.material_name) +
                '<small>' +
                h(i.material_sku) +
                ' · ' +
                h(i.unit) +
                '</small></div>' +
                (!i.done || i.review
                  ? btn(i.review ? 'Recontar' : 'Contar', 'form:count:' + i.id, null, 'primary')
                  : tag('Contado')) +
                '</div>',
            )
            .join(''),
          tools(c.status === 'ABERTO' && can('finish') && btn('Finalizar inventário', 'form:finish:' + c.id)),
        ),
      )
      .join('')
  );
}
function agenda() {
  return (
    tools(add('Agendar', 'schedule'), can('dock') && add('Doca', 'dock')) +
    (D.agenda
      .filter((x) => match(x.partner, x.document, x.vehicle_plate, x.status, x.dock, x.start_at))
      .sort(
        (x, y) =>
          Number(x.start_at.slice(0, 10) < D.day) - Number(y.start_at.slice(0, 10) < D.day) ||
          x.start_at.localeCompare(y.start_at),
      )
      .map((x) => {
        const next = {
          AGENDADO: [
            ['Chegou', 'CHEGOU'],
            ['Não compareceu', 'NAO_COMPARECEU'],
            ['Cancelar', 'CANCELADO'],
          ],
          CHEGOU: [['Entrar na doca', 'EM_DOCA']],
          EM_DOCA: [['Concluir', 'CONCLUIDO']],
        };
        return card(
          x.partner + ' · ' + x.dock,
          dt(x.start_at) + ' · ' + x.type + ' · ' + x.document + ' · ' + (x.vehicle_plate || ''),
          tag(x.status),
          '<small>Chegada ' +
            dt(x.arrived_at) +
            ' · Início ' +
            dt(x.started) +
            ' · Fim ' +
            dt(x.finished_at) +
            '</small>',
          tools(
            x.status === 'EM_DOCA' && x.type === 'RECEBIMENTO' && btn('Conferir NF', 'form:receive:' + x.id),
            ...(next[x.status] || []).map(([t, s]) => btn(t, 'stage:' + x.id + ':' + s)),
          ),
        );
      })
      .join('') || empty)
  );
}
function history() {
  return panel(
    'Últimos 500 lançamentos',
    table(
      [
        'Data',
        'Movimento',
        'Material',
        'Qtd.',
        'Origem',
        'Destino',
        'Lotes',
        'Documento',
        'Motivo',
        'Operador',
      ],
      D.moves
        .filter((x) =>
          match(
            x.material_sku,
            x.material_name,
            x.user_name,
            x.document,
            x.type,
            ...D.flow.filter((y) => y.mid === x.id).map((y) => y.batch),
          ),
        )
        .map((x) => [
          dt(x.created_at),
          x.type,
          x.material_name,
          num(x.quantity) + ' ' + x.unit,
          x.from_code,
          x.to_code,
          D.flow
            .filter((y) => y.mid === x.id)
            .map((y) => y.batch + ' × ' + num(y.qty))
            .join(', '),
          x.document,
          x.reason,
          x.user_name,
        ]),
    ),
  );
}
function audit() {
  return panel(
    'Últimas 300 ações',
    table(
      ['Data', 'Autor', 'Ação', 'Detalhe'],
      D.journal
        .filter((x) => match(x.action, x.actor, x.detail))
        .map((x) => [dt(x.stamp), x.actor, titles[x.action] || x.action, x.detail]),
    ),
  );
}
function settings() {
  return (
    tools(...['location', 'material', 'vendor', 'dock', 'user'].filter(can).map((a) => add(titles[a], a))) +
    (can('user')
      ? panel(
          'Equipe',
          D.users
            .map(
              (x) =>
                '<p>' +
                h(x.login) +
                ' · ' +
                h(x.role) +
                ' ' +
                (!x.enabled
                  ? tag('Inativo', true)
                  : x.login !== D.user.login
                    ? btn('Desativar', 'do:disable:' + x.login)
                    : '') +
                '</p>',
            )
            .join(''),
        )
      : '') +
    panel(
      'Fornecedores',
      table(
        ['Nome', 'Contato'],
        D.vendors.map((x) => [x.name, x.contact]),
      ),
    ) +
    panel(
      'Docas',
      table(
        ['Nome', 'Tipo', 'Expediente', 'Janela'],
        D.docks.map((x) => [x.name, x.type, x.open_time + ' – ' + x.close_time, x.slot_minutes + ' min']),
      ),
    ) +
    panel('Endereços', D.locations.map((l) => tag(l.code)).join(' '))
  );
}
function pending() {
  return panel(
    'Fila deste aparelho',
    '<p>Apenas os registros confirmados pelo servidor alteram o saldo. Confira a posição antes de reenviar. A fila para na primeira divergência.</p>' +
      tools(btn('Sincronizar', 'sync', RefreshCw, 'primary')) +
      queue
        .map((x, i) =>
          card(
            titles[x.a],
            dt(x.time),
            tag('Pendente', true),
            h([mat(x.p.mat)?.name, x.p.qty, x.p.doc, x.p.worker].filter(Boolean).join(' · ')),
            tools(btn('Descartar', 'drop:' + i)),
          ),
        )
        .join(''),
  );
}
function map() {
  if (!D.locations.length) return add('Cadastrar endereço', 'location');
  return panel(
    'Localizar material',
    field('target', 'Material', materials(), selected || D.mats[0]?.id) +
      '<p id="places"></p><div class="scene"><div class="space"></div></div><div class="fields">' +
      field('spin', 'Girar', 'range', 27) +
      field('zoom', 'Zoom', 'range', 52) +
      '</div><small>Esquema por rua, prateleira e posição. Laranja indica saldo físico. Sem escala real.</small>',
  );
}
function drawMap() {
  if (!$('.space')) return;
  const target = $('[name=target]'),
    space = $('.space');
  const draw = () => {
    const points = D.lots.filter((x) => x.mat === target.value);
    $('#places').textContent =
      points.map((x) => loc(x.loc) + ' · ' + num(x.qty) + ' · ' + x.batch).join('  /  ') || 'Sem saldo';
    const vals = (k) =>
      [...new Set(D.locations.map((x) => x[k]))].sort((a, b) => a.localeCompare(b, 'pt', { numeric: true }));
    const streets = vals('street'),
      cols = vals('position'),
      levels = vals('shelf');
    const center = (a, v) => a.indexOf(v) - (a.length - 1) / 2;
    const scale =
      (Math.min(
        1.3,
        $('.scene').clientWidth / (cols.length * 80 + streets.length * 80),
        300 / (levels.length * 57 + streets.length * 50),
      ) *
        Number($('[name=zoom]').value)) /
      49;
    space.style.transform =
      'scale(' + scale + ') rotateX(-24deg) rotateY(' + (Number($('[name=spin]').value) - 50) * 1.45 + 'deg)';
    space.innerHTML = D.locations
      .map(
        (l) =>
          '<div class="box ' +
          (points.some((x) => x.loc === l.id) ? 'hit' : '') +
          '" style="transform:translate3d(' +
          (center(cols, l.position) * 65 - 29) +
          'px,' +
          (-center(levels, l.shelf) * 47 - 22) +
          'px,' +
          center(streets, l.street) * 106 +
          'px)"><div class="face front">' +
          h(l.code) +
          '</div><div class="face top"></div><div class="face side"></div><div class="face side left"></div></div>',
      )
      .join('');
  };
  for (const x of document.querySelectorAll('.panel input,.panel select')) x.oninput = draw;
  draw();
}
function reports() {
  const d = D.dashboard,
    pc = (x) => (x == null ? '—' : num(x) + '%'),
    sum = (a) => a.reduce((x, y) => x + y, 0);
  const list = D.mats
    .map((m) => {
      const q = D.stats.find((s) => s.mat === m.id)?.qty || 0;
      return { ...m, q, v: q * m.unit_cost };
    })
    .sort((a, b) => b.v - a.v);
  let acc = 0;
  const total = sum(list.map((m) => m.v));
  const rows = list.map((m) => {
    const start = total ? acc / total : 1;
    acc += m.v;
    const point = (m.q / 30) * (m.lead ?? 7) + (m.safety ?? m.min_stock);
    return [
      m.sku,
      m.name,
      m.unit,
      m.quantity,
      m.held,
      avail(m),
      m.q,
      Math.round(m.v * 100) / 100,
      m.v ? (start < 0.8 ? 'A' : start < 0.95 ? 'B' : 'C') : '—',
      m.q ? Math.round((30 * avail(m)) / m.q) : '—',
      Math.ceil(point),
      avail(m) <= point
        ? Math.max(0, Math.ceil(Math.max(point, m.max_stock || 0) - avail(m) - (m.ordered || 0)))
        : 0,
    ];
  });
  const header = [
    'SKU',
    'Material',
    'Un.',
    'Físico',
    'Reserva',
    'Livre',
    'Saídas 30d',
    'Valor saídas R$',
    'ABC',
    'Cobertura dias',
    'Ponto',
    'Comprar',
  ];
  dataReport = [header, ...rows];
  const done = D.agenda.filter((x) => x.started && x.finished_at),
    avg = (k1, k2) =>
      done.length
        ? Math.round(sum(done.map((x) => (Date.parse(x[k1]) - Date.parse(x[k2])) / 60000)) / done.length) +
          ' min'
        : '—';
  const req = D.requests.filter((x) => x.status === 'ATENDIDA' || x.status === 'APROVADA');
  const last = D.counts
    .filter((c) => c.finished_at)
    .sort((a, b) => b.finished_at.localeCompare(a.finished_at))[0];
  const depts = {};
  for (const x of D.issues) {
    const k = '• ' + x.dept;
    depts[k] = (depts[k] || 0) + x.qty * mat(x.mat).unit_cost;
  }
  return (
    tools(btn('Salvar PDF', 'print', FileText), btn('Excel de estoque', 'excel', FileText, 'primary')) +
    stats([
      ['Valor físico', money(d.stockValue)],
      ['Sem disponível', list.filter((m) => avail(m) <= 0).length],
      ['Sem saída há 30 dias', list.filter((m) => !m.q && m.quantity).length],
      ['Acurácia · ' + (last?.name || '—'), pc(d.lastAccuracy)],
      ['Pontualidade 30d', pc(d.onTimeRate)],
      ['Espera média', avg('started', 'arrived_at')],
      ['Operação em doca', avg('finished_at', 'started')],
      [
        'Pedidos completos / aprovados',
        pc(req.length ? (req.filter((x) => x.status === 'ATENDIDA').length / req.length) * 100 : null),
      ],
      ['Giro estimado 30d', d.stockValue ? num(total / d.stockValue) + '×' : '—'],
    ]) +
    panel(
      'Reposição e curva ABC',
      table(header, rows) +
        '<small>Consumo bruto de 30 dias a custo cadastrado. ABC por contribuição acumulada de valor (80% e 95%). Ponto = média diária × prazo + segurança. Compra desconta o que já foi encomendado. Giro usa estoque atual como aproximação. Tempos consideram operações com horários registrados.</small>',
    ) +
    panel(
      'Entregas brutas por setor',
      table(
        ['Setor', 'Valor'],
        Object.entries(depts).map(([k, v]) => [k, money(v)]),
      ),
    ) +
    panel(
      'Ajustes nos últimos 500 movimentos',
      table(
        ['Data', 'SKU', 'Diferença', 'Valor'],
        D.moves
          .filter((x) => x.type === 'AJUSTE')
          .map((x) => [
            dt(x.created_at),
            x.material_sku,
            x.quantity,
            money(x.quantity * mat(x.material_id).unit_cost),
          ]),
      ),
    )
  );
}
function excel() {
  const files = {};
  const xml = (name, value) => (files[name] = strToU8('<?xml version="1.0" encoding="UTF-8"?>' + value));
  const ns = 'http://schemas.openxmlformats.org/',
    rel = ns + 'officeDocument/2006/relationships',
    ss = ns + 'spreadsheetml/2006/main';
  const relation = (type, target) =>
    '<Relationships xmlns="' +
    ns +
    'package/2006/relationships"><Relationship Id="rId1" Type="' +
    rel +
    '/' +
    type +
    '" Target="' +
    target +
    '"/></Relationships>';
  xml(
    '[Content_Types].xml',
    '<Types xmlns="' +
      ns +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  );
  xml('_rels/.rels', relation('officeDocument', 'xl/workbook.xml'));
  xml('xl/_rels/workbook.xml.rels', relation('worksheet', 'worksheets/sheet1.xml'));
  xml(
    'xl/workbook.xml',
    '<workbook xmlns="' +
      ss +
      '" xmlns:r="' +
      rel +
      '"><sheets><sheet name="Estoque" sheetId="1" r:id="rId1"/></sheets></workbook>',
  );
  xml(
    'xl/worksheets/sheet1.xml',
    '<worksheet xmlns="' +
      ss +
      '"><cols><col min="1" max="12" width="19" customWidth="1"/><col min="2" max="2" width="42" customWidth="1"/></cols><sheetData>' +
      dataReport
        .map(
          (r) =>
            '<row>' +
            r
              .map((x) =>
                typeof x === 'number'
                  ? '<c><v>' + x + '</v></c>'
                  : '<c t="inlineStr"><is><t>' + h(x) + '</t></is></c>',
              )
              .join('') +
            '</row>',
        )
        .join('') +
      '</sheetData><autoFilter ref="A1:L' +
      dataReport.length +
      '"/></worksheet>',
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([zipSync(files)]));
  a.download = 'Estoque-' + D.day + '.xlsx';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function field(k, label, type = 'text', v = '', required = true) {
  const name = ' name="' + k + '" ' + (required ? 'required' : '');
  const opts = Array.isArray(type);
  const input = opts
    ? '<select' +
      name +
      '><option value="">Selecione</option>' +
      type
        .map((x) => {
          const [id, t] = Array.isArray(x) ? x : [x, x];
          return '<option value="' + h(id) + '" ' + (id === v ? 'selected' : '') + '>' + h(t) + '</option>';
        })
        .join('') +
      '</select>'
    : '<input' +
      name +
      ' type="' +
      (type === 'qty' ? 'text' : type) +
      '" ' +
      (type === 'qty' ? 'inputmode="decimal"' : '') +
      (type === 'file'
        ? ' accept="image/*"'
        : type === 'checkbox'
          ? v
            ? ' checked'
            : ''
          : ' value="' + h(v) + '"') +
      '>';
  return '<label>' + h(label) + input + '</label>';
}
const materials = () => D.mats.map((m) => [m.id, m.sku + ' · ' + m.name + ' (' + m.unit + ')']);
const locations = () => D.locations?.map((x) => [x.id, x.code]) || [];
const titles = {
  user: 'Usuário',
  disable: 'Desativar conta',
  vendor: 'Fornecedor',
  dock: 'Doca',
  location: 'Endereço',
  material: 'Material',
  plan: 'Planejar reposição',
  receive: 'Conferir recebimento',
  resolve: 'Tratar avaria',
  transfer: 'Transferir material',
  issue: 'Retirar material',
  giveback: 'Devolver material',
  request: 'Pedir material',
  serve: 'Separar e entregar',
  approve: 'Aprovar pedido',
  reserve: 'Atualizar reserva',
  cancel: 'Cancelar saldo',
  start: 'Abrir inventário',
  count: 'Contar posição',
  finish: 'Finalizar inventário',
  adjust: 'Ajustar por lote',
  schedule: 'Agendar doca',
  stage: 'Atualizar etapa',
};
const f = field,
  optional = (k, l, t = 'text', v = '') => f(k, l, t, v, false),
  q = (k = 'qty', l = 'Quantidade', v = '') => f(k, l, 'qty', v);
function show(title, html) {
  dialog.innerHTML =
    '<div class="bar"><h2>' +
    h(title) +
    '</h2>' +
    btn('Fechar', 'close', X) +
    '</div>' +
    html +
    '<div class="error" role="alert"></div>';
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function form(a, id = '') {
  const appt = D.agenda?.find((x) => x.id === id);
  const item = D.requests.flatMap((x) => x.items).find((i) => i.id === id);
  const line = D.counts?.flatMap((c) => c.items).find((i) => i.id === id);
  const m = mat(id) || mat(item?.material_id || line?.material_id);
  const locs = locations(),
    product = f('mat', 'Material', materials(), m?.id),
    address = f('loc', 'Endereço', locs, m?.default_location_id),
    doc = f('doc', 'Documento / NF', 'text', appt?.document),
    reason = f('reason', 'Motivo'),
    lot = f('batch', 'Lote') + optional('expiry', 'Validade', 'date'),
    note = optional('note', 'Observações'),
    vendors = (D.vendors || []).map((x) => x.name);
  const staff =
    f('worker', 'Nome de quem recebe') +
    f('badge', 'Matrícula') +
    optional('equipment', 'Equipamento') +
    reason +
    '<section>Assinatura do recebedor<canvas width="760" height="210"></canvas>' +
    btn('Limpar assinatura', 'erase') +
    '</section>';
  const hint = '<section id="hint"></section>';
  const row = () =>
    '<section class="rowline">' + f('item', 'Material', materials(), m?.id) + q('amount') + '</section>';
  const html = {
    user: () =>
      f('login', 'Usuário') +
      f('role', 'Perfil', ['Administrador', 'Supervisor', 'Almoxarife', 'Conferente', 'Solicitante']) +
      f('password', 'Senha (mín. 12)', 'password'),
    location: () => f('street', 'Rua') + f('shelf', 'Prateleira') + f('position', 'Posição') + note,
    material: () =>
      f('sku', 'SKU') +
      f('name', 'Nome') +
      optional('barcode', 'Código de barras') +
      f('category', 'Categoria') +
      f('unit', 'Unidade', ['UN', 'PC', 'PR', 'KG', 'M', 'L', 'RL', 'CX', 'BR', 'GL', 'RM', 'PCT'], 'UN') +
      address +
      q('min', 'Mínimo', 0) +
      q('max', 'Máximo', 100) +
      q('cost', 'Custo unitário', 0) +
      optional('expiryRequired', 'Exigir validade (FEFO)', 'checkbox'),
    plan: () =>
      product +
      q('lead', 'Prazo do fornecedor em dias', m.lead ?? 7) +
      q('safety', 'Segurança', m.safety ?? m.min_stock) +
      q('ordered', 'Já encomendado', m.ordered || 0) +
      f('rotation', 'Política', ['FIFO', 'FEFO'], m.rotation) +
      optional('expiryRequired', 'Validade obrigatória', 'checkbox', m.expiryRequired),
    vendor: () => f('vendor', 'Razão social') + optional('contact', 'Contato'),
    dock: () =>
      f('name', 'Doca') +
      f('type', 'Operação', ['MISTA', 'RECEBIMENTO', 'EXPEDICAO']) +
      f('open', 'Abertura', 'time', '07:00') +
      f('close', 'Fechamento', 'time', '18:00') +
      q('slot', 'Janela em minutos', 60),
    schedule: () =>
      f('type', 'Tipo', ['RECEBIMENTO', 'EXPEDICAO'], 'RECEBIMENTO') +
      f(
        'dock',
        'Doca',
        D.docks.map((d) => [d.id, d.name + ' · ' + d.open_time + '–' + d.close_time]),
      ) +
      f('date', 'Dia', 'date', D.day) +
      '<div id="slots"></div><div id="partner"></div>' +
      doc +
      optional('carrier', 'Transportadora') +
      optional('plate', 'Placa') +
      optional('driver', 'Motorista') +
      q('volumes', 'Volumes', 1) +
      note,
    receive: () =>
      f('vendor', 'Fornecedor', vendors, appt?.partner) +
      doc +
      product +
      address +
      lot +
      q('expected', 'Quantidade da NF') +
      q('actual', 'Recebido físico') +
      q('damaged', 'Avariados', 0) +
      optional('photo', 'Foto da conferência', 'file') +
      optional('note', 'Motivo se houver diferença') +
      '<section id="net"></section>',
    resolve: () => f('result', 'Destino', ['Liberar', 'Devolver']) + reason,
    transfer: () => product + hint + address + f('to', 'Destino', locs) + q() + doc + reason,
    issue: () =>
      product +
      hint +
      address +
      q() +
      f('kind', 'Tipo', ['Consumo', 'EPI', 'Ferramenta'], 'Consumo') +
      '<section id="extra"></section>' +
      f('dept', 'Setor / centro de custo') +
      f('os', 'OS ou documento') +
      staff,
    serve: () =>
      '<section>' +
      h(m.name) +
      ' · pendente ' +
      num(item.qty_requested - item.qty_served) +
      ' ' +
      h(m.unit) +
      '</section>' +
      hint +
      address +
      q() +
      staff,
    giveback: () => address + q() + f('condition', 'Condição', ['Apto', 'Avariado']) + reason,
    request: () =>
      f('dept', 'Setor / centro de custo') +
      f('priority', 'Prioridade', ['NORMAL', 'ALTA', 'URGENTE', 'BAIXA'], 'NORMAL') +
      note +
      '<section id="lines">' +
      row() +
      '</section>' +
      btn('Adicionar item', 'line', Plus),
    start: () =>
      f('name', 'Nome da contagem') +
      optional('street', 'Filtrar rua', [...new Set(D.locations.map((x) => x.street))]) +
      optional('category', 'Filtrar categoria', [...new Set(D.mats.map((x) => x.category))]),
    count: () =>
      '<section>' +
      h(line.location_code + ' · ' + line.material_name + ' · ' + line.unit) +
      '</section>' +
      f('addressCheck', 'Confirme o código do endereço') +
      f('skuCheck', 'SKU ou código de barras') +
      q('qty', 'Quantidade física') +
      btn('Ler SKU', 'readsku', ScanLine),
    finish: () =>
      reason +
      '<section>Confirme a revisão das divergências. Os ajustes serão lançados no estoque.</section>',
    adjust: () => product + address + lot + q('qty', 'Novo saldo deste lote na posição') + doc + reason,
  }[a]();
  show(
    titles[a],
    '<form><div class="fields">' +
      html +
      '</div><div class="tools"><button class="primary">Confirmar</button></div></form>',
  );
  const F = $('dialog form'),
    el = (k) => F.elements.namedItem(k);
  if (['issue', 'receive', 'request', 'transfer', 'adjust'].includes(a)) {
    const list = a === 'request' ? el('item') : el('mat');
    if (a !== 'request')
      list.parentElement.insertAdjacentHTML(
        'beforebegin',
        '<section>' + btn('Buscar por código', 'picksku', ScanLine) + '</section>',
      );
  }
  if (a === 'request')
    $('[data-act=line]').onclick = () => $('#lines').insertAdjacentHTML('beforeend', row());
  function suggest() {
    const x = mat(el('mat')?.value) || m;
    if (!x) return;
    const lots = ordered(x).filter((l) => !l.expiry || l.expiry >= D.day);
    if ($('#hint'))
      $('#hint').innerHTML =
        '<small>' +
        x.rotation +
        ' · Saldo livre ' +
        num(avail(x)) +
        '</small>' +
        table(
          ['Posição', 'Lote', 'Validade', 'Saldo'],
          lots.map((l) => [loc(l.loc), l.batch, br(l.expiry), num(l.qty)]),
        );
    if (el('loc')) el('loc').value = ($('#hint') && lots[0]?.loc) || x.default_location_id;
  }
  if (el('mat') && a !== 'plan') el('mat').onchange = suggest;
  if (a === 'plan') el('mat').disabled = true;
  if ($('#hint')) suggest();
  if (a === 'issue') {
    el('kind').onchange = () =>
      ($('#extra').innerHTML =
        el('kind').value === 'EPI'
          ? f('ca', 'CA') + f('size', 'Tamanho')
          : el('kind').value === 'Ferramenta'
            ? f('due', 'Devolver até', 'date')
            : '');
  }
  if (a === 'schedule') {
    const renderSlots = () => {
      const d = D.docks.find((d) => d.id === el('dock').value);
      const list = [],
        min = (t) => +t.slice(0, 2) * 60 + Number(t.slice(3));
      if (d)
        for (let t = min(d.open_time); t + d.slot_minutes <= min(d.close_time); t += d.slot_minutes) {
          const time = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
          const start = Date.parse(el('date').value + 'T' + time + ':00-03:00'),
            end = start + d.slot_minutes * 60000;
          if (
            end > Date.now() &&
            !D.agenda.some(
              (x) =>
                x.dock_id === d.id &&
                !['CANCELADO', 'NAO_COMPARECEU'].includes(x.status) &&
                Date.parse(x.start_at) < end &&
                Date.parse(x.end_at) > start,
            )
          )
            list.push(time);
        }
      $('#slots').innerHTML = f('time', 'Horário livre', list);
    };
    el('date').onchange = el('dock').onchange = renderSlots;
    renderSlots();
    el('type').onchange = () =>
      ($('#partner').innerHTML =
        el('type').value === 'RECEBIMENTO' ? f('partner', 'Fornecedor', vendors) : f('partner', 'Cliente'));
    el('type').onchange();
  }
  if (a === 'receive') {
    if (appt) {
      el('vendor').disabled = true;
      el('doc').readOnly = true;
    }
    F.oninput = () => {
      const n = (k) => Number(el(k).value.replace(',', '.'));
      $('#net').textContent =
        'Liberado para estoque: ' +
        num(n('actual') - n('damaged')) +
        ' · Diferença: ' +
        num(n('actual') - n('expected'));
    };
  }
  let signed = false;
  const canvas = $('canvas');
  if (canvas) {
    const c = canvas.getContext('2d');
    c.lineWidth = 4;
    c.lineCap = 'round';
    const draw = (e) => {
      const b = canvas.getBoundingClientRect();
      c.lineTo(
        ((e.clientX - b.left) * canvas.width) / b.width,
        ((e.clientY - b.top) * canvas.height) / b.height,
      );
      c.stroke();
    };
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      c.beginPath();
      draw(e);
    };
    canvas.onpointermove = (e) => {
      if (canvas.hasPointerCapture(e.pointerId) && e.buttons) {
        signed = true;
        draw(e);
      }
    };
    $('[data-act=erase]').onclick = () => {
      signed = false;
      c.clearRect(0, 0, 760, 210);
    };
  }
  F.onsubmit = (e) => {
    e.preventDefault();
    guard(async () => {
      const p = Object.fromEntries(new FormData(F));
      if (id) p.id = id;
      if (a === 'request') {
        p.lines = [...F.querySelectorAll('.rowline')].map((x) => ({
          mat: x.querySelector('select').value,
          qty: x.querySelector('input').value,
        }));
        delete p.item;
        delete p.amount;
      }
      if (a === 'plan') p.mat = id;
      if (a === 'receive') {
        p.appt = appt?.id || '';
        p.vendor = el('vendor').value;
        p.photo = await photo(el('photo').files[0]);
      }
      if (
        a === 'count' &&
        (p.addressCheck.trim().toUpperCase() !== line.location_code.toUpperCase() ||
          ![line.material_sku, line.barcode].includes(p.skuCheck.trim()))
      )
        throw Error('Posição ou material não confere.');
      if (canvas) {
        if (!signed) throw Error('Assine antes de confirmar.');
        p.signed = canvas.toDataURL();
      }
      await commit(a, p);
    });
  };
}
async function photo(file) {
  if (!file) return '';
  const img = await createImageBitmap(file),
    canvas = document.createElement('canvas'),
    scale = Math.min(1, 900 / Math.max(img.width, img.height));
  canvas.width = img.width * scale;
  canvas.height = img.height * scale;
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas.toDataURL('image/jpeg', 0.67);
}
async function commit(a, p) {
  const ok = await post(a, p);
  dialog.close();
  render();
  const product = mat(p.mat || D.requests.flatMap((x) => x.items).find((x) => x.id === p.id)?.material_id);
  const status =
    ok && online && product && ['serve', 'issue', 'receive'].includes(a)
      ? ' Disponível: ' +
        num(avail(product)) +
        ' ' +
        product.unit +
        (avail(product) <= product.min_stock ? ' · Repor estoque.' : '')
      : '';
  notify(ok ? 'Operação confirmada.' + status : 'Salvo na fila. Aguarde confirmação antes de movimentar.');
}
async function guard(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    if (e.status === 401) return login(e.message);
    if (e.name === 'TypeError' && !navigator.onLine) online = false;
    if (dialog.open && $('dialog .error')) {
      $('dialog .error').textContent = e.message;
      $('dialog .error').scrollIntoView();
    } else notify(e.message);
  } finally {
    busy = false;
  }
}
async function scan(inForm) {
  if (dialog.querySelector('video')) return;
  const section = document.createElement('section');
  section.innerHTML =
    '<video muted playsinline></video>' +
    field('manual', 'Código digitado') +
    btn('Usar código', 'manual') +
    btn('Parar leitura', 'stop');
  if (!inForm) show('Ler etiqueta', '');
  dialog.append(section);
  section.scrollIntoView();
  const stop = () => {
    reader?.stop();
    section.remove();
    if (!inForm) dialog.close();
  };
  const answer = (code) => {
    stop();
    if (inForm === 'picksku') {
      const m = D.mats.find((x) => x.sku === code.trim().toUpperCase() || x.barcode === code.trim());
      if (!m) {
        $('dialog .error').textContent = 'Código não localizado.';
        return;
      }
      const select = $('dialog [name=mat]');
      select.value = m.id;
      select.dispatchEvent(new Event('change'));
      select.scrollIntoView();
    } else if (inForm) $('[name=skuCheck]').value = code;
    else {
      filter = code;
      render();
    }
  };
  section.querySelector('[data-act=manual]').onclick = () => answer(section.querySelector('input').value);
  section.querySelector('[data-act=stop]').onclick = stop;
  try {
    reader = await new BrowserMultiFormatReader().decodeFromVideoDevice(
      undefined,
      section.querySelector('video'),
      (result, _, ctrl) => {
        if (result) {
          ctrl.stop();
          answer(result.getText());
        }
      },
    );
    if (!section.isConnected) reader.stop();
  } catch {
    section.prepend('Câmera indisponível. Digite o código.');
  }
}
dialog.onclose = () => {
  reader?.stop();
  dialog.classList.remove('printable');
};
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-act]');
  if (!button) {
    if (!e.target.closest('aside')) $('aside')?.classList.remove('open');
    return;
  }
  const [a, id, extra] = button.dataset.act.split(':');
  if (a === 'close') {
    dialog.close();
    return;
  }
  if (['manual', 'line', 'erase', 'stop'].includes(a)) return;
  guard(async () => {
    switch (a) {
      case 'menu':
        $('aside').classList.toggle('open');
        break;
      case 'go':
        go(id);
        break;
      case 'map':
        selected = id;
        go('map');
        break;
      case 'form':
        form(id, extra);
        break;
      case 'do':
        if (confirm((titles[id] || 'Confirmar') + '?')) await commit(id, { id: extra });
        break;
      case 'stage':
        if (confirm('Registrar ' + extra + '?')) await commit('stage', { id, status: extra });
        break;
      case 'proofprint': {
        const issue = D.issues.find((x) => x.id === id);
        const { image } = await api('proof', { kind: 'signed', id });
        const m = mat(issue.mat);
        show(
          'Ficha de entrega',
          panel(
            issue.kind + ' · ' + D.org,
            table(
              ['Registro', 'Informação'],
              [
                ['Identificação', issue.id],
                ['Recebedor', issue.worker],
                ['Matrícula', issue.badge],
                ['Setor', issue.dept],
                ['Material', m.sku + ' · ' + m.name],
                ['Quantidade', num(issue.qty) + ' ' + m.unit],
                ['CA', issue.ca],
                ['Tamanho', issue.size],
                ['OS', issue.os],
                ['Equipamento', issue.equipment],
                ['Motivo', issue.reason],
                ['Entregue por', issue.actor],
                ['Data', dt(issue.stamp)],
                ['Vencimento do empréstimo', br(issue.due)],
                ['Devoluções', issue.condition],
              ],
            ) +
              '<p>Assinatura do recebedor</p><img alt="Assinatura" style="width:310px" src="' +
              h(image) +
              '">',
          ) + btn('Imprimir ficha', 'print', FileText),
        );
        dialog.classList.add('printable');
        break;
      }
      case 'photo':
      case 'signed': {
        const x = await api('proof', { kind: a, id });
        if (x?.image) show('Comprovante', '<img alt="Comprovante" src="' + h(x.image) + '">');
        break;
      }
      case 'scan':
      case 'readsku':
      case 'picksku':
        scan(a === 'scan' ? false : a);
        break;
      case 'sync':
        await sync();
        break;
      case 'drop':
        if (confirm('Descartar esta pendência local? Confirme antes se a operação já foi registrada.')) {
          queue.splice(+id, 1);
          await persist();
          render();
        }
        break;
      case 'refresh':
        if (queue.length) go('sync');
        else {
          await refresh();
          render();
          notify('Dados atualizados.');
        }
        break;
      case 'print':
        window.print();
        break;
      case 'excel':
        excel();
        break;
      case 'logout':
        if (
          queue.length &&
          !confirm(
            'Há pendências criptografadas neste aparelho. Entre com a mesma conta para sincronizar. Sair?',
          )
        )
          break;
        if (!queue.length) await vault.clear();
        try {
          await api('logout');
        } catch {}
        D = null;
        queue = [];
        login();
        break;
    }
  });
});
window.addEventListener('offline', () => {
  online = false;
  if (logged && !dialog.open) render();
});
window.addEventListener('online', () => {
  if (logged && !dialog.open)
    guard(async () => {
      await refresh();
      render();
      if (queue.length) notify('Conexão restaurada. Revise a fila.');
    });
});
setInterval(() => {
  if (!logged) return;
  if (until < Date.now()) {
    login('Turno encerrado. Entre novamente.');
    return;
  }
  if (
    online &&
    !busy &&
    !dialog.open &&
    !queue.length &&
    !document.hidden &&
    document.activeElement === document.body
  )
    guard(async () => {
      const old = D.rev;
      await refresh();
      if (D.rev !== old) render();
    });
}, 30000);
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => notify('Sem cache offline.'));
login();

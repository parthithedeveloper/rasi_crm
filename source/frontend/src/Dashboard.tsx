import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Activity, ArrowRight, ChartNoAxesCombined, CircleCheck, CircleX, ContactRound, Crosshair, Target, UsersRound } from 'lucide-react'
import { actionLabels, currency, dateLabel, get, useReference, type History, type Module, type RecordItem, type Reference } from './api'
import { RecordIdentity } from './RecordIdentity'
import { RecordLink } from './recordNavigation'
import { Badge, DataTable, Empty, ErrorState, PageTitle, Skeleton } from './ui'

type Group = { name: string; slug: string; count: number; value?: string }
type TeamMember = { id: number; name: string; lead_count: number; pipeline_value: string; won_revenue: string }
type DashboardData = {
  metrics: Record<string, string | number>; lead_status: Group[]; pipeline: Group[];
  recent_leads: RecordItem[]; recent_opportunities: RecordItem[]; recent_activities: History[]; team_performance: TeamMember[];
}

const count = (value: number | string) => Number(value).toLocaleString('en-IN')
const chartColors = ['#6354d8', '#4d7ed5', '#9463cb', '#d08a38', '#368eab', '#339777', '#d46784']
const statusColors: Record<string, string> = {
  new: '#6354d8', contacted: '#4d7ed5', qualified: '#368eab', converted: '#339777',
  unqualified: '#d08a38', lost: '#d46784', 'closed-won': '#339777', 'closed-lost': '#d46784',
}
const chartColor = (group: Group, index: number) => statusColors[group.slug] ?? chartColors[index % chartColors.length]

function LeadStatusChart({ groups }: { groups: Group[] }) {
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  let start = 0
  const segments = groups.map((group, index) => {
    const end = start + (total ? group.count / total * 100 : 0)
    const segment = `${chartColor(group, index)} ${start}% ${end}%`
    start = end
    return segment
  })
  return <section className="card dashboard-panel">
    <div className="panel-heading"><h2>Lead status</h2><Link to="/leads">View leads <ArrowRight size={15} /></Link></div>
    <div className="donut-layout">
      <div className="donut" aria-hidden="true" style={{ background: total ? `conic-gradient(${segments.join(',')})` : '#edebf5' }}>
        <div><strong>{count(total)}</strong><span>Leads</span></div>
      </div>
      <ul className="chart-legend">{groups.map((group, index) => <li key={group.slug}>
        <i style={{ background: chartColor(group, index) }} /><span>{group.name}</span><strong>{count(group.count)}</strong>
      </li>)}</ul>
    </div>
  </section>
}

function OpportunityChart({ groups, won, lost }: { groups: Group[]; won: number | string; lost: number | string }) {
  const max = Math.max(1, ...groups.map(group => group.count))
  return <section className="card dashboard-panel">
    <div className="panel-heading"><h2>Opportunity pipeline</h2><span className="chart-unit">Deals by stage</span></div>
    <ul className="pipeline-chart">{groups.map((group, index) => <li key={group.slug}>
      <span>{group.name}</span>
      <div className="bar-track" aria-hidden="true"><div style={{ width: `${group.count / max * 100}%`, background: chartColor(group, index) }} /></div>
      <strong>{count(group.count)}</strong>
    </li>)}</ul>
    <div className="pipeline-outcomes">
      <span><CircleCheck size={16} />{count(won)} won</span><span><CircleX size={16} />{count(lost)} lost</span>
    </div>
  </section>
}

function RecentRecords({ records, module, reference }: {
  records: RecordItem[]; module: 'leads' | 'opportunities'; reference?: Reference;
}) {
  const lookup = module === 'leads' ? reference?.lead_statuses : reference?.opportunity_stages
  return <section className="card dashboard-panel">
    <div className="panel-heading"><h2>Recent {module}</h2><Link to={`/${module}`}>View all <ArrowRight size={15} /></Link></div>
    {records.length ? <ul className="dashboard-records">{records.map(record => {
      const state = lookup?.find(item => item.id === record[module === 'leads' ? 'lead_status_id' : 'opportunity_stage_id'])
      return <li key={record.id}>
        <RecordIdentity module={module} record={record} secondary={record.company_name ? String(record.company_name) : dateLabel(record.created_at, reference?.settings)} />
        {state && <Badge label={state.name} slug={state.slug} />}
      </li>
    })}</ul> : <Empty label={`No recent ${module}`} />}
  </section>
}

export function Dashboard() {
  const reference = useReference()
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: async () => (await get<DashboardData>('/dashboard')).data })
  const settings = reference.data?.settings
  const data = dashboard.data
  const metrics = data?.metrics
  const conversion = metrics && Number(metrics.total_leads) ? Math.round(Number(metrics.converted_leads) / Number(metrics.total_leads) * 100) : 0

  return <div className="sales-dashboard">
    <PageTitle title="Dashboard" description="Track leads, deal value, and recent activity." />
    {dashboard.isPending && <Skeleton />}
    {dashboard.isError && <ErrorState error={dashboard.error} retry={() => dashboard.refetch()} />}
    {data && metrics && <>
      <section className="pipeline-overview" aria-label="Pipeline overview">
        <div className="pipeline-figures">
          <div className="pipeline-figure">
            <h2><ChartNoAxesCombined size={18} />Open pipeline value</h2>
            <strong>{currency(metrics.pipeline_value, settings)}</strong>
            <span>{count(metrics.open_opportunities)} open opportunities</span>
          </div>
          <div className="pipeline-figure">
            <h2><CircleCheck size={18} />Won revenue</h2>
            <strong>{currency(metrics.won_revenue, settings)}</strong>
            <span>{count(metrics.won_opportunities)} closed-won deals</span>
          </div>
        </div>
        <Link className="button pipeline-link" to="/opportunities?view=kanban">View pipeline <ArrowRight size={17} /></Link>
      </section>
      <div className="dashboard-metrics">
        {([
          ['Total leads', metrics.total_leads, `${count(metrics.new_leads)} new leads`, UsersRound, 'violet', '/leads'],
          ['Total contacts', metrics.total_contacts, null, ContactRound, 'blue', '/contacts'],
          ['Total opportunities', metrics.total_opportunities, `${count(metrics.open_opportunities)} open`, Target, 'amber', '/opportunities'],
          ['Converted leads', metrics.converted_leads, `${conversion}% conversion rate`, Crosshair, 'green', null],
        ] as const).map(([label, value, caption, Icon, color, path]) => <section className="card dashboard-stat" key={label}>
          <span className={`stat-icon tint-${color}`}><Icon size={20} aria-hidden="true" /></span>
          {path && <Link className="stat-link" to={path} aria-label={`View ${path.slice(1)}`}><ArrowRight size={17} /></Link>}
          <div><span>{label}</span><strong>{count(value)}</strong>{caption && <small>{caption}</small>}</div>
        </section>)}
      </div>
      <div className="dashboard-grid dashboard-charts">
        <OpportunityChart groups={data.pipeline} won={metrics.won_opportunities} lost={metrics.lost_opportunities} />
        <LeadStatusChart groups={data.lead_status} />
      </div>
      <div className="dashboard-grid">
        <RecentRecords records={data.recent_leads} module="leads" reference={reference.data} />
        <RecentRecords records={data.recent_opportunities} module="opportunities" reference={reference.data} />
      </div>
      {data.team_performance.length > 0 && <section className="card dashboard-panel team-report">
        <div className="panel-heading"><h2>Team performance</h2></div>
        <DataTable label="Team performance" items={data.team_performance} keyFor={member => member.id} columns={[
          { name: 'Representative', render: member => member.name },
          { name: 'Leads', render: member => member.lead_count },
          { name: 'Open pipeline', render: member => currency(member.pipeline_value, settings) },
          { name: 'Won revenue', render: member => currency(member.won_revenue, settings) },
        ]} />
      </section>}
      <section className="card dashboard-panel">
        <div className="panel-heading"><h2>Recent CRM activity</h2></div>
        {data.recent_activities.length ? <ul className="activity-timeline">{data.recent_activities.map(item => <li key={item.id}>
          <span className="timeline-icon" aria-hidden="true"><Activity size={16} /></span>
          <div><RecordLink module={item.record_type as Module} id={Number(item.record_id)}>{actionLabels[item.action || ''] || item.action}</RecordLink>
            <small>{[item.author?.name, item.record_type].filter(Boolean).join(' · ')}</small></div>
          <time dateTime={item.created_at}>{dateLabel(item.created_at, settings)}</time>
        </li>)}</ul> : <Empty label="No recent CRM activity" />}
      </section>
    </>}
  </div>
}

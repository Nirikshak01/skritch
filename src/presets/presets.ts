export interface PresetItem {
  id: string;
  name: string;
  shortName: string;
  description: string;
  code: string;
}

export const PRESETS: PresetItem[] = [
  {
    id: 'pomodoro',
    name: 'Study / Pomodoro Planner',
    shortName: 'Pomodoro',
    description: 'Focus sliders, sound toggles, checkable study tasks & live progress',
    code: `state mode = "Focus"
state focusMins = 25
state breakMins = 5
state sessions = 3
state running = false
state soundOn = true
state autoStart = false
state task1 = true
state task2 = true
state task3 = false
state task4 = false

root = Stack(width=840, gap=14, children=[headerRow, modeTabs, kpiGrid, mainGrid])

headerRow = Row(align="between", children=[titleBlock, statusBadge])
titleBlock = Stack(gap=2, children=[appTitle, appSub])
appTitle = Text(content="Study & Pomodoro Planner", size="xl", weight="bold")
appSub = Text(content="Mode: @mode  ·  Focus @focusMins min / Break @breakMins min", size="sm", tone="muted")
statusBadge = Badge(label="@mode Mode", tone="accent")

modeTabs = Tabs(bind=@mode, options=["Focus", "Short Break", "Deep Work"])

kpiGrid = Grid(cols=3, gap=14, children=[mFocus, mDone, mSessions])
mFocus = Metric(label="Focus Interval", value=@focusMins, suffix=" min", sub="Break: @breakMins min", tone="accent")
mDone = Metric(label="Tasks Checked", value=@task1+@task2+@task3+@task4, suffix=" / 4", sub="@{round((@task1+@task2+@task3+@task4)/4*100)}% complete", tone="positive")
mSessions = Metric(label="Sessions Logged", value=@sessions, sub="Total: @{@sessions*@focusMins} focused mins")

mainGrid = Grid(cols=2, gap=14, children=[controlsCard, tasksCard])

controlsCard = Card(title="Timer & Preferences", subtitle="Drag sliders or flip toggles directly on canvas", children=[sFocus, sBreak, d1, tSound, tAuto, btnRow])
sFocus = Slider(label="Focus Duration", bind=@focusMins, min=15, max=90, step=5, unit=" min")
sBreak = Slider(label="Break Duration", bind=@breakMins, min=5, max=30, step=5, unit=" min")
d1 = Divider()
tSound = Toggle(label="Completion Chime Sound", bind=@soundOn)
tAuto = Toggle(label="Auto-start Next Session", bind=@autoStart)
btnRow = Row(gap=10, children=[btnStart, btnReset])
btnStart = Button(label="Log Session (+1)", variant="primary", onClick=inc(sessions, 1))
btnReset = Button(label="Reset", variant="secondary", onClick=reset())

tasksCard = Card(title="Today's Study Checklist", subtitle="Check tasks to recompute progress live", children=[progBar, d2, c1, c2, c3, c4, quickBtns])
progBar = Progress(label="Session Completion", value=(@task1+@task2+@task3+@task4)/4*100, max=100, tone="positive")
d2 = Divider()
c1 = Checkbox(label="Review graph algorithms & complexity notes", bind=@task1)
c2 = Checkbox(label="Sketch Canvas 2D hit-testing architecture", bind=@task2)
c3 = Checkbox(label="Solve 3 dynamic programming practice problems", bind=@task3)
c4 = Checkbox(label="Summarize key takeaways in study journal", bind=@task4)
quickBtns = Row(gap=10, children=[btnAll, btnClear])
btnAll = Button(label="Check All", variant="secondary", onClick=set(task1, true); set(task2, true); set(task3, true); set(task4, true))
btnClear = Button(label="Uncheck All", variant="secondary", onClick=set(task1, false); set(task2, false); set(task3, false); set(task4, false))`,
  },
  {
    id: 'budget',
    name: 'Personal Budget & Expense Board',
    shortName: 'Budget',
    description: 'Category sliders dynamically redrawing live BarChart & savings metrics',
    code: `state view = "Monthly"
state income = 6400
state housing = 2100
state food = 850
state travel = 520
state savings = 1650

root = Stack(width=860, gap=14, children=[topRow, viewTabs, metricsGrid, bodyGrid])

topRow = Row(align="between", children=[headStack, badgeRow])
headStack = Stack(gap=2, children=[hTitle, hSub])
hTitle = Text(content="Personal Budget & Cashflow", size="xl", weight="bold")
hSub = Text(content="Monthly Net Income: $@income  ·  View: @view", size="sm", tone="muted")
badgeRow = Row(gap=8, children=[bRate, bStatus])
bRate = Badge(label="@{round(@savings/@income*100)}% Saved", tone="positive")
bStatus = Badge(label="Live Balance", tone="accent")

viewTabs = Tabs(bind=@view, options=["Monthly", "Quarterly", "Annual Plan"])

metricsGrid = Grid(cols=3, gap=14, children=[mRemaining, mSavingsRate, mSpent])
mRemaining = Metric(label="Remaining Balance", value=@income-@housing-@food-@travel-@savings, prefix="$", sub="After fixed spend & savings", tone="accent")
mSavingsRate = Metric(label="Savings Rate", value=round(@savings/@income*100), suffix="%", sub="$@savings / mo set aside", tone="positive")
mSpent = Metric(label="Total Expenses", value=@housing+@food+@travel, prefix="$", sub="@{round((@housing+@food+@travel)/@income*100)}% of income")

bodyGrid = Grid(cols=2, gap=14, children=[slidersCard, chartCard])

slidersCard = Card(title="Allocate Monthly Budget", subtitle="Drag sliders to update chart & remaining balance", children=[slHousing, slFood, slTravel, slSavings, actRow])
slHousing = Slider(label="Housing & Utilities", bind=@housing, min=800, max=3500, step=50, prefix="$")
slFood = Slider(label="Food & Groceries", bind=@food, min=200, max=1800, step=25, prefix="$")
slTravel = Slider(label="Travel & Commute", bind=@travel, min=100, max=1500, step=25, prefix="$")
slSavings = Slider(label="Savings & Index Funds", bind=@savings, min=200, max=3000, step=50, prefix="$")
actRow = Row(gap=10, children=[btnBoost, btnResetBudget])
btnBoost = Button(label="+ $200 Savings", variant="primary", onClick=inc(savings, 200))
btnResetBudget = Button(label="Reset Budget", variant="secondary", onClick=reset())

chartCard = Card(title="Allocation Breakdown", subtitle="Hover bars for exact dollar tooltips", children=[allocChart, dChart, trendSpark, budgetProg])
allocChart = BarChart(data=[@housing, @food, @travel, @savings], labels=["Housing", "Food", "Travel", "Savings"], prefix="$", height=185)
dChart = Divider()
trendSpark = Sparkline(title="6-Month Savings Trend ($)", data=[1240, 1380, 1410, 1520, 1590, @savings], tone="positive", height=76)
budgetProg = Progress(label="Income Allocated", value=(@housing+@food+@travel+@savings)/@income*100, max=100, tone="accent")`,
  },
  {
    id: 'habits',
    name: 'Interactive Habit Tracker',
    shortName: 'Habits',
    description: 'Checkable habit grid, streak metrics, weekly chart & live canvas note input',
    code: `state streak = 14
state h1 = true
state h2 = true
state h3 = true
state h4 = false
state h5 = true
state h6 = false
state dailyGoal = "Ship the rough.js canvas renderer before 6pm"

root = Stack(width=840, gap=14, children=[topBar, statRow, habitCard, bottomGrid])

topBar = Row(align="between", children=[titleCol, streakBadge])
titleCol = Stack(gap=2, children=[htTitle, htSub])
htTitle = Text(content="Daily Habit Sketchbook", size="xl", weight="bold")
htSub = Text(content="Focus Note: @dailyGoal", size="sm", tone="muted")
streakBadge = Badge(label="@streak Day Streak", tone="positive")

statRow = Grid(cols=3, gap=14, children=[mScore, mCount, mStreak])
mScore = Metric(label="Today's Score", value=round((@h1+@h2+@h3+@h4+@h5+@h6)/6*100), suffix="%", sub="Live daily completion", tone="accent")
mCount = Metric(label="Habits Done", value=@h1+@h2+@h3+@h4+@h5+@h6, suffix=" / 6", sub="Tap boxes below to toggle", tone="positive")
mStreak = Metric(label="Current Streak", value=@streak, suffix=" days", sub="Best streak: 21 days")

habitCard = Card(title="Today's Rituals", subtitle="Check off habits to watch progress & Today's bar climb", children=[habitProg, dH, habitGrid])
habitProg = Progress(label="Daily Consistency", value=(@h1+@h2+@h3+@h4+@h5+@h6)/6*100, max=100, tone="positive")
dH = Divider()
habitGrid = Grid(cols=2, gap=10, children=[ch1, ch2, ch3, ch4, ch5, ch6])
ch1 = Checkbox(label="Morning 5k Run", bind=@h1)
ch2 = Checkbox(label="Deep Reading (30 mins)", bind=@h2)
ch3 = Checkbox(label="Drink 2L Water", bind=@h3)
ch4 = Checkbox(label="Zero Refined Sugar", bind=@h4)
ch5 = Checkbox(label="Code & Build 1 Hour", bind=@h5)
ch6 = Checkbox(label="10-Min Mindfulness", bind=@h6)

bottomGrid = Grid(cols=2, gap=14, children=[weekCard, noteCard])
weekCard = Card(title="Weekly Consistency", subtitle="Habits completed per day (out of 6)", children=[weekChart])
weekChart = BarChart(data=[5, 6, 4, 6, 5, 4, @h1+@h2+@h3+@h4+@h5+@h6], labels=["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Today"], height=180)

noteCard = Card(title="Daily Intention (Canvas Input)", subtitle="Click the input box below and type directly on canvas", children=[noteInput, noteBtns, tipText])
noteInput = Input(label="Today's Main Goal", bind=@dailyGoal, placeholder="Click and type your goal...")
noteBtns = Row(gap=10, children=[btnLogDay, btnClearGoal])
btnLogDay = Button(label="Log Streak (+1)", variant="primary", onClick=inc(streak, 1))
btnClearGoal = Button(label="Clear Note", variant="secondary", onClick=clear(dailyGoal))
tipText = Text(content="Press Enter or Escape to finish typing in the canvas field.", size="xs", tone="muted")`,
  },
  {
    id: 'saas',
    name: 'Mini SaaS Metrics Board',
    shortName: 'SaaS KPIs',
    description: 'KPI strip, sparklines, growth/churn sliders & 6-month revenue forecast chart',
    code: `state range = "90D"
state mrr = 42
state users = 1840
state growth = 14
state churn = 3
state annualDiscount = true

root = Stack(width=880, gap=14, children=[saasHeader, rangeTabs, kpiStrip, forecastGrid])

saasHeader = Row(align="between", children=[sTitleCol, sTagRow])
sTitleCol = Stack(gap=2, children=[sTitle, sSub])
sTitle = Text(content="SaaS Revenue & Growth Board", size="xl", weight="bold")
sSub = Text(content="Window: @range  ·  Net Monthly Growth: @{@growth-@churn}%", size="sm", tone="muted")
sTagRow = Row(gap=8, children=[bRange, bBilling])
bRange = Badge(label="@range View", tone="accent")
bBilling = Badge(label="Annual Promo: @annualDiscount", tone="secondary")

rangeTabs = Tabs(bind=@range, options=["30D", "90D", "12M"])

kpiStrip = Grid(cols=4, gap=12, children=[kMrr, kUsers, kChurn, kLtv])
kMrr = Metric(label="Current MRR", value=@mrr, prefix="$", suffix="k", sub="+@growth% gross growth", tone="accent")
kUsers = Metric(label="Active Teams", value=@users, sub="+@{round(@users*@growth/100)} projected", tone="positive")
kChurn = Metric(label="Monthly Churn", value=@churn, suffix="%", sub="Target < 4%", tone="warning")
kLtv = Metric(label="LTV / CAC", value=round((12/@churn)*(1+@annualDiscount*0.2)*10)/10, suffix="x", sub="Healthy > 3.0x", tone="positive")

forecastGrid = Grid(cols=2, gap=14, children=[simCard, projCard])

simCard = Card(title="Growth Model Levers", subtitle="Adjust assumptions to recalculate 6-month MRR projection", children=[slMrr, slGrowth, slChurn, dS, tgAnnual, sparkVelocity, saasBtns])
slMrr = Slider(label="Starting MRR ($k)", bind=@mrr, min=10, max=120, step=2, prefix="$", unit="k")
slGrowth = Slider(label="Monthly Growth Rate", bind=@growth, min=2, max=30, step=1, unit="%")
slChurn = Slider(label="Monthly Churn Rate", bind=@churn, min=1, max=12, step=1, unit="%")
dS = Divider()
tgAnnual = Toggle(label="Include 20% Annual Prepay Boost", bind=@annualDiscount)
sparkVelocity = Sparkline(title="Active Seat Velocity", data=[1120, 1290, 1410, 1580, 1720, @users], tone="accent", height=72)
saasBtns = Row(gap=10, children=[btnAddUsers, btnResetSaas])
btnAddUsers = Button(label="+100 Teams", variant="primary", onClick=inc(users, 100))
btnResetSaas = Button(label="Reset Model", variant="secondary", onClick=reset())

projCard = Card(title="6-Month Projected MRR ($k)", subtitle="Compounded live from Growth minus Churn", children=[projChart, dP, arrProg])
projChart = BarChart(data=[@mrr, round(@mrr*(1+(@growth-@churn)/100)), round(@mrr*(1+(@growth-@churn)/100)^2), round(@mrr*(1+(@growth-@churn)/100)^3), round(@mrr*(1+(@growth-@churn)/100)^4), round(@mrr*(1+(@growth-@churn)/100)^5)], labels=["M1", "M2", "M3", "M4", "M5", "M6"], prefix="$", suffix="k", height=225)
dP = Divider()
arrProg = Progress(label="Progress to $100k MRR Milestone", value=@mrr, max=100, tone="positive")`,
  },
];

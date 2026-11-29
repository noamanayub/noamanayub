import fs from 'node:fs'
import path from 'node:path'

const USERNAME = 'noamanayub'
const TOKEN = process.env.GITHUB_TOKEN || ''
const SVG_PATH = path.resolve(process.cwd(), 'neofetch.svg')

function headers() {
  const h = {
    'User-Agent': 'noamanayub-profile-updater',
    Accept: 'application/vnd.github+json',
  }
  if (TOKEN) h.Authorization = `Bearer ${TOKEN}`
  return h
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function dotPad(totalWidth, leftLen, rightLen) {
  const count = Math.max(2, totalWidth - leftLen - rightLen)
  return '.'.repeat(count)
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: headers() })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return res.json()
}

async function fetchTotalCommits() {
  if (!TOKEN) return null
  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          totalCommitContributions
          restrictedContributionsCount
        }
      }
    }
  `
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...headers(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: USERNAME } }),
  })
  if (!res.ok) return null
  const data = await res.json()
  const cc = data?.data?.user?.contributionsCollection
  if (!cc) return null
  return (cc.totalCommitContributions || 0) + (cc.restrictedContributionsCount || 0)
}

async function main() {
  const user = await fetchJson(`https://api.github.com/users/${USERNAME}`)
  const repos = await fetchJson(`https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner`)

  const totalRepos = Number(user.public_repos ?? repos.length ?? 0)
  const totalFollowers = Number(user.followers ?? 0)
  const totalStars = Array.isArray(repos)
    ? repos.reduce((sum, r) => sum + Number(r.stargazers_count || 0), 0)
    : 0

  const langCounts = new Map()
  if (Array.isArray(repos)) {
    for (const r of repos) {
      if (!r.language) continue
      const label = r.language === 'Jupyter Notebook' ? 'Python' : r.language === 'TypeScript' ? 'TS' : r.language
      langCounts.set(label, (langCounts.get(label) || 0) + 1)
    }
  }
  const topLangs = [...langCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name)
    .join(', ') || 'Python, C, TS'

  const commits = await fetchTotalCommits()

  const reposStr = totalRepos.toLocaleString('en-US')
  const starsStr = totalStars.toLocaleString('en-US')
  const followersStr = totalFollowers.toLocaleString('en-US')
  const commitsStr = commits !== null ? commits.toLocaleString('en-US') : 'Active'

  const dotsRepos = dotPad(18, 'Repos: '.length + 1, reposStr.length)
  const dotsStars = dotPad(17, 'Stars: '.length + 1, starsStr.length)
  const dotsFollowers = dotPad(17, 'Followers: '.length + 1, followersStr.length)

  const line1 = `  <text id="stat-line-1" class="mono" x="360" y="402"><tspan class="key">Repos</tspan><tspan class="dots">: ${dotsRepos} </tspan><tspan class="val">${escapeXml(reposStr)}</tspan><tspan class="dots"> | </tspan><tspan class="key">Stars</tspan><tspan class="dots">: ${dotsStars} </tspan><tspan class="val">${escapeXml(starsStr)}</tspan><tspan class="dots"> | </tspan><tspan class="key">Followers</tspan><tspan class="dots">: ${dotsFollowers} </tspan><tspan class="val">${escapeXml(followersStr)}</tspan></text>`

  const dotsCommits = dotPad(18, 'Commits: '.length + 1, commitsStr.length)
  const dotsPrimary = dotPad(37, 'Primary: '.length + 1, topLangs.length)
  const line2 = `  <text id="stat-line-2" class="mono" x="360" y="420"><tspan class="key">Commits</tspan><tspan class="dots">: ${dotsCommits} </tspan><tspan class="val">${escapeXml(commitsStr)}</tspan><tspan class="dots"> | </tspan><tspan class="key">Primary</tspan><tspan class="dots">: ${dotsPrimary} </tspan><tspan class="green">${escapeXml(topLangs)}</tspan></text>`

  let svg = fs.readFileSync(SVG_PATH, 'utf8')
  svg = svg.replace(/^.*id="stat-line-1".*$/m, line1)
  svg = svg.replace(/^.*id="stat-line-2".*$/m, line2)
  fs.writeFileSync(SVG_PATH, svg, 'utf8')
  console.log(`Updated neofetch.svg: repos=${reposStr}, stars=${starsStr}, followers=${followersStr}, commits=${commitsStr}, langs=${topLangs}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

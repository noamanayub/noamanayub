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
  const commitsStr = commits !== null ? commits.toLocaleString('en-US') : '40'

  const dotsCommits = dotPad(18, 'Commits: '.length + 1, commitsStr.length)
  const dotsPrimary = dotPad(37, 'Primary: '.length + 1, topLangs.length)
  const line2 = `  <text id="stat-line-2" class="mono" x="360" y="402"><tspan class="key">Commits</tspan><tspan class="dots">: ${dotsCommits} </tspan><tspan class="val">${escapeXml(commitsStr)}</tspan><tspan class="dots"> | </tspan><tspan class="key">Primary</tspan><tspan class="dots">: ${dotsPrimary} </tspan><tspan class="green">${escapeXml(topLangs)}</tspan></text>`

  const oldSvg = fs.readFileSync(SVG_PATH, 'utf8')
  const newSvg = oldSvg.replace(/^.*id="stat-line-2".*$/m, line2)
  if (newSvg !== oldSvg) {
    fs.writeFileSync(SVG_PATH, newSvg, 'utf8')
    const readmePath = path.resolve(process.cwd(), 'README.md')
    if (fs.existsSync(readmePath)) {
      const readme = fs.readFileSync(readmePath, 'utf8')
      const bumped = readme.replace(/\.\/neofetch\.svg(\?v=\d+)?/, `./neofetch.svg?v=${Math.floor(Date.now() / 1000)}`)
      fs.writeFileSync(readmePath, bumped, 'utf8')
    }
  }
  console.log(`Updated neofetch.svg: commits=${commitsStr}, langs=${topLangs}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

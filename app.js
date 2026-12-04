import {
  loadPortfolioData,
  resolveMediaUrl,
  getVisitorSession,
  signOutVisitor,
  registerVisitor,
  submitContactMessage,
  getAdminSession,
} from './store.js';
import { initAdminCms, openAdminModal } from './admin.js';

let portfolioData = null;
let pendingProjectId = null;

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeUrl(url) {
  const raw = String(url ?? '').trim();
  if (!raw) return '';
  if (
    raw.startsWith('https://') ||
    raw.startsWith('http://') ||
    raw.startsWith('mailto:') ||
    raw.startsWith('blob:') ||
    raw.startsWith('idb://') ||
    raw.startsWith('./') ||
    raw.startsWith('#')
  ) {
    return raw;
  }
  return '';
}

export function showToast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add('hidden'), 3200);
}

export function applyTheme(theme = {}) {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme.preset || 'peacock');
  if (theme.accentColor) root.style.setProperty('--accent', theme.accentColor);
  if (theme.accentColor2) root.style.setProperty('--accent-2', theme.accentColor2);
  if (theme.borderRadius !== undefined) {
    root.style.setProperty('--radius', `${Number(theme.borderRadius) || 16}px`);
  }

  const headingFont = theme.headingFont || 'Space Grotesk';
  const bodyFont = theme.bodyFont || 'Inter';
  root.style.setProperty('--font-heading', `'${headingFont}', system-ui, sans-serif`);
  root.style.setProperty('--font-body', `'${bodyFont}', system-ui, sans-serif`);

  const fontLink = document.getElementById('dynamic-fonts-link');
  if (fontLink) {
    const families = Array.from(new Set([headingFont, bodyFont]))
      .map((f) => `family=${encodeURIComponent(f)}:wght@400;500;600;700`)
      .join('&');
    fontLink.href = `https://fonts.googleapis.com/css2?${families}&display=swap`;
  }
}

function getInitials(name) {
  const parts = String(name || 'YN').trim().split(/\s+/);
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'YN';
}

function updateVisitorStatusUI() {
  const visitor = getVisitorSession();
  const isOwner = Boolean(getAdminSession());
  const label = document.getElementById('visitor-status-label');
  const dot = document.querySelector('#visitor-status-btn .status-indicator');
  const logoutBtn = document.getElementById('visitor-logout-btn');
  const navbar = document.getElementById('navbar');
  const footer = document.getElementById('site-footer');

  const unlocked = Boolean(visitor?.name || isOwner);
  navbar?.classList.toggle('hidden', !unlocked);
  footer?.classList.toggle('hidden', !unlocked);

  if (visitor?.name) {
    label.textContent = `Hi, ${visitor.name.split(' ')[0]}`;
    dot?.classList.add('online');
    logoutBtn?.classList.remove('hidden');
  } else if (isOwner) {
    label.textContent = 'Owner Preview';
    dot?.classList.add('online');
    logoutBtn?.classList.add('hidden');
  } else {
    label.textContent = 'Visitor';
    dot?.classList.remove('online');
    logoutBtn?.classList.add('hidden');
  }
}

function renderInlineAddButtons() {
  document.querySelectorAll('.owner-quick-add').forEach((el) => el.remove());
  if (!getAdminSession()) return;

  const sections = [
    { id: 'education', tab: 'education', label: '+ Add Education' },
    { id: 'internships', tab: 'internships', label: '+ Add Internship' },
    { id: 'projects', tab: 'projects', label: '+ Add Project' },
    { id: 'certifications', tab: 'certifications', label: '+ Add Certification' },
    { id: 'hackathons', tab: 'hackathons', label: '+ Add Hackathon' },
    { id: 'mentors', tab: 'mentors', label: '+ Add Inspiration' },
  ];

  sections.forEach(({ id, tab, label }) => {
    const head = document.querySelector(`#${id} .section-head`);
    if (!head) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill-btn pill-primary owner-quick-add';
    btn.style.marginTop = '0.6rem';
    btn.textContent = label;
    btn.addEventListener('click', () => openAdminModal(tab, true));
    head.appendChild(btn);
  });
}

export async function renderPortfolio(data) {
  portfolioData = data;
  applyTheme(data.theme);

  const p = data.profile || {};
  // Live Announcement Ticker
  const tickerBar = document.getElementById('live-ticker-bar');
  const tickerText = document.getElementById('live-ticker-text');
  if (p.liveBannerEnabled !== false && p.liveBannerText) {
    tickerText.textContent = p.liveBannerText;
    tickerBar?.classList.remove('hidden');
  } else {
    tickerBar?.classList.add('hidden');
  }

  document.title = `${p.name || 'Portfolio'} — Personal Portfolio`;
  document.getElementById('nav-brand-text').textContent = p.brandName || p.name || 'Portfolio';
  document.getElementById('hero-badge').textContent = p.badge || 'Portfolio';
  document.getElementById('hero-name').textContent = p.name || 'Your Name';
  startHeadlineCycle(p.headline || '');
  document.getElementById('hero-intro').textContent = p.intro || '';
  document.getElementById('hero-initials').textContent = getInitials(p.name);
  document.getElementById('footer-copy').textContent = `© ${new Date().getFullYear()} ${p.name || 'Portfolio'}`;

  // Profile portrait
  const portraitImg = document.getElementById('hero-portrait-img');
  const portraitFallback = document.getElementById('hero-portrait-fallback');
  const avatarSrc = await resolveMediaUrl(safeUrl(p.avatarUrl));
  if (avatarSrc) {
    portraitImg.src = avatarSrc;
    portraitImg.classList.remove('hidden');
    portraitFallback.classList.add('hidden');
  } else {
    portraitImg.classList.add('hidden');
    portraitFallback.classList.remove('hidden');
  }

  // Hero socials
  const socialsEl = document.getElementById('hero-socials');
  socialsEl.innerHTML = (p.socials || [])
    .filter((s) => safeUrl(s.url))
    .map(
      (s) =>
        `<a class="social-chip" href="${escapeHtml(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.label)} &nearr;</a>`
    )
    .join('');

  // About
  document.getElementById('about-bio').textContent = p.aboutBio || '';
  document.getElementById('about-stats').innerHTML = (p.stats || [])
    .map(
      (st) =>
        `<div class="stat-box"><strong>${escapeHtml(st.value)}</strong><span>${escapeHtml(st.label)}</span></div>`
    )
    .join('');
  document.getElementById('about-skills').innerHTML = (p.skills || [])
    .map((sk) => `<span class="skill-chip">${escapeHtml(sk)}</span>`)
    .join('');

  // Education
  const eduList = document.getElementById('education-list');
  const eduCards = await Promise.all(
    (data.education || []).map(async (ed) => {
      const isCurrent = /pursuing|current/i.test(ed.status || '');
      const logoSrc = await resolveMediaUrl(safeUrl(ed.logoUrl));
      return `
        <article class="card timeline-item">
          <div class="edu-header">
            <div class="edu-inst-row">
              <div class="inst-logo-box">
                ${
                  logoSrc
                    ? `<img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(ed.institution)}" loading="lazy" />`
                    : escapeHtml(getInitials(ed.institution || 'ED'))
                }
              </div>
              <div>
                <span class="badge ${isCurrent ? 'badge-accent' : 'badge-neutral'}">${escapeHtml(ed.status || 'Education')}</span>
                <h3 style="margin-top:0.45rem">${escapeHtml(ed.degree)}</h3>
                <p class="muted-text">${escapeHtml(ed.institution)}</p>
              </div>
            </div>
            <div style="text-align:right">
              <strong>${escapeHtml(ed.period)}</strong>
              ${ed.grade ? `<p class="muted-text">${escapeHtml(ed.grade)}</p>` : ''}
            </div>
          </div>
          ${ed.highlights ? `<p style="margin:0.5rem 0 0;color:var(--muted)">${escapeHtml(ed.highlights)}</p>` : ''}
        </article>`;
    })
  );
  eduList.innerHTML = eduCards.join('');

  // Internships (with Company Logos & Document Links)
  const internGrid = document.getElementById('internships-grid');
  const internCards = await Promise.all(
    (data.internships || []).map(async (it) => {
      const logoSrc = await resolveMediaUrl(safeUrl(it.logoUrl));
      const docDefs = [
        { label: 'Offer Letter', url: it.offerLetterUrl },
        { label: 'Recommendation Letter', url: it.recommendationLetterUrl },
        { label: 'Certificate', url: it.certificateUrl },
        { label: 'Report Card', url: it.reportCardUrl },
        ...(it.extraDocs || []),
      ];
      const resolvedDocs = (
        await Promise.all(
          docDefs.map(async (d) => ({
            label: d.label || d.title || 'Document',
            url: await resolveMediaUrl(safeUrl(d.url)),
          }))
        )
      ).filter((d) => d.url);

      return `
        <article class="card hack-card">
          <div class="edu-header" style="margin-bottom:0">
            <div class="edu-inst-row">
              <div class="inst-logo-box">
                ${
                  logoSrc
                    ? `<img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(it.company)}" loading="lazy" />`
                    : escapeHtml(getInitials(it.company || 'IN'))
                }
              </div>
              <div>
                <span class="badge badge-accent">${escapeHtml(it.mode || 'Internship')}</span>
                <h3 style="margin-top:0.35rem">${escapeHtml(it.role)}</h3>
                <p style="margin:0;color:var(--accent);font-weight:600">${escapeHtml(it.company)}</p>
              </div>
            </div>
            <span class="muted-text" style="font-size:0.85rem">${escapeHtml(it.period || '')}</span>
          </div>
          <p style="margin:0;color:var(--muted)">${escapeHtml(it.summary || '')}</p>
          ${
            resolvedDocs.length
              ? `<div class="chip-grid" style="margin-top:auto">
                  ${resolvedDocs
                    .map(
                      (d) =>
                        `<a class="btn btn-secondary btn-sm" href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.label)} &nearr;</a>`
                    )
                    .join('')}
                </div>`
              : `<p class="muted-text" style="font-size:0.82rem;margin-top:auto">Upload Offer Letter, Recommendation, Certificate &amp; Report Card in Admin CMS.</p>`
          }
        </article>`;
    })
  );
  internGrid.innerHTML = internCards.join('');

  // Projects
  const projGrid = document.getElementById('projects-grid');
  const projectCards = await Promise.all(
    (data.projects || []).map(async (proj) => {
      const thumbSrc = await resolveMediaUrl(safeUrl(proj.thumbnailUrl));
      const pdfCount = (proj.pdfs || []).length;
      const pubCount = (proj.publications || []).length;
      const customAccent = proj.cardAccent ? `style="border-top: 3px solid ${escapeHtml(proj.cardAccent)}"` : '';
      return `
        <article class="card project-card" data-project-id="${escapeHtml(proj.id)}" ${customAccent} tabindex="0" role="button">
          <div class="project-thumb">
            ${
              thumbSrc
                ? `<img src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(proj.title)}" loading="lazy" />`
                : `<div class="project-thumb-placeholder">${escapeHtml(proj.title)}</div>`
            }
            <div class="project-badges-overlay">
              ${proj.category ? `<span class="overlay-pill">${escapeHtml(proj.category)}</span>` : ''}
              ${pdfCount ? `<span class="overlay-pill">${pdfCount} PDF / Paper${pdfCount > 1 ? 's' : ''}</span>` : ''}
              ${pubCount ? `<span class="overlay-pill">${pubCount} Publication${pubCount > 1 ? 's' : ''}</span>` : ''}
            </div>
          </div>
          <div class="project-body">
            <div class="edu-header" style="margin-bottom:0">
              <h3>${escapeHtml(proj.title)}</h3>
              <span class="muted-text" style="font-size:0.84rem">${escapeHtml(proj.period || '')}</span>
            </div>
            <p>${escapeHtml(proj.summary)}</p>
            <div class="chip-grid">
              ${(proj.tags || []).map((t) => `<span class="skill-chip">${escapeHtml(t)}</span>`).join('')}
            </div>
            <span class="link-btn" style="margin-top:auto;font-size:0.86rem">Explore media, PDFs &amp; links &rarr;</span>
          </div>
        </article>`;
    })
  );
  projGrid.innerHTML = projectCards.join('');

  projGrid.querySelectorAll('.project-card').forEach((card) => {
    const open = () => handleProjectOpen(card.dataset.projectId);
    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });

  // Certifications (Grouped by Company / Issuer with Logo; click to explore individual certificates & PDFs)
  const certGrid = document.getElementById('certifications-grid');
  const groupsMap = new Map();
  (data.certifications || []).forEach((c) => {
    const issuer = (c.issuer || 'Other').trim();
    if (!groupsMap.has(issuer)) {
      groupsMap.set(issuer, { issuer, logoUrl: c.logoUrl || '', items: [] });
    }
    const g = groupsMap.get(issuer);
    if (!g.logoUrl && c.logoUrl) g.logoUrl = c.logoUrl;
    g.items.push(c);
  });

  const companyGroups = Array.from(groupsMap.values());
  const companyCards = await Promise.all(
    companyGroups.map(async (grp, idx) => {
      const logoSrc = await resolveMediaUrl(safeUrl(grp.logoUrl));
      const hue = (idx * 47 + 195) % 360;
      const previewNames = grp.items.slice(0, 2).map((it) => it.title).join(' • ');
      return `
        <article class="card cert-card company-cert-card" data-issuer="${escapeHtml(grp.issuer)}" tabindex="0" role="button">
          <div class="company-badge-row">
            <div class="company-logo-box" style="${logoSrc ? '' : `background:hsl(${hue} 70% 38%)`}">
              ${
                logoSrc
                  ? `<img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(grp.issuer)}" loading="lazy" />`
                  : escapeHtml(getInitials(grp.issuer))
              }
            </div>
            <div>
              <h3>${escapeHtml(grp.issuer)}</h3>
              <span class="badge badge-accent">${grp.items.length} Certificate${grp.items.length > 1 ? 's' : ''}</span>
            </div>
          </div>
          <p class="muted-text" style="font-size:0.9rem">${escapeHtml(previewNames)}${grp.items.length > 2 ? ` + ${grp.items.length - 2} more` : ''}</p>
          <span class="link-btn" style="margin-top:auto;font-size:0.86rem">Open certificates &amp; PDFs &rarr;</span>
        </article>`;
    })
  );
  certGrid.innerHTML = companyCards.join('');

  certGrid.querySelectorAll('.company-cert-card').forEach((card) => {
    const open = () => openCompanyCertsModal(card.dataset.issuer);
    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });

  // Hackathons & Ideathons
  const hackGrid = document.getElementById('hackathons-grid');
  const hackCards = await Promise.all(
    (data.hackathons || []).map(async (h) => {
      const imgSrc = await resolveMediaUrl(safeUrl(h.imageUrl));
      const linkHref = safeUrl(h.projectLink);
      return `
        <article class="card hack-card">
          ${imgSrc ? `<img class="cert-thumb" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(h.eventName)}" loading="lazy" />` : ''}
          <div class="edu-header" style="margin-bottom:0">
            <span class="badge badge-accent">${escapeHtml(h.type || 'Hackathon')}</span>
            <span class="muted-text" style="font-size:0.85rem">${escapeHtml(h.date || '')}</span>
          </div>
          <h3>${escapeHtml(h.eventName)}</h3>
          ${h.award ? `<p style="margin:0;color:var(--accent);font-weight:600">${escapeHtml(h.award)}</p>` : ''}
          ${h.role ? `<p class="muted-text" style="margin:0;font-size:0.88rem">Role: ${escapeHtml(h.role)}</p>` : ''}
          <p style="margin:0;color:var(--muted)">${escapeHtml(h.summary || '')}</p>
          ${linkHref ? `<a class="link-btn" href="${escapeHtml(linkHref)}" target="_blank" rel="noopener noreferrer">View Submission &nearr;</a>` : ''}
        </article>`;
    })
  );
  hackGrid.innerHTML = hackCards.join('');

  // Mentors & Inspirations
  const mentorGrid = document.getElementById('mentors-grid');
  const mentorCards = await Promise.all(
    (data.mentors || []).map(async (m) => {
      const photoSrc = await resolveMediaUrl(safeUrl(m.photoUrl));
      const profHref = safeUrl(m.profileUrl);
      return `
        <article class="card mentor-card">
          <div class="mentor-header">
            ${
              photoSrc
                ? `<img class="mentor-avatar" src="${escapeHtml(photoSrc)}" alt="${escapeHtml(m.name)}" loading="lazy" />`
                : `<div class="mentor-avatar">${escapeHtml(getInitials(m.name))}</div>`
            }
            <div>
              <h3>${escapeHtml(m.name)}</h3>
              <p class="muted-text" style="font-size:0.86rem">${escapeHtml(m.role || '')}</p>
            </div>
          </div>
          <p style="margin:0;color:var(--muted)">&ldquo;${escapeHtml(m.note || '')}&rdquo;</p>
          ${profHref ? `<a class="link-btn" href="${escapeHtml(profHref)}" target="_blank" rel="noopener noreferrer">Profile &nearr;</a>` : ''}
        </article>`;
    })
  );
  mentorGrid.innerHTML = mentorCards.join('');

  // Contact
  document.getElementById('contact-subtitle').textContent = p.contactSubtitle || '';
  const contactLinks = [];
  if (p.email) {
    contactLinks.push({ label: 'Email', value: p.email, url: `mailto:${p.email}` });
  }
  (p.socials || []).forEach((s) => {
    if (safeUrl(s.url)) contactLinks.push({ label: s.label, value: s.url, url: s.url });
  });
  document.getElementById('contact-links').innerHTML = contactLinks
    .map(
      (c) => `
      <a class="contact-link-item" href="${escapeHtml(safeUrl(c.url))}" target="_blank" rel="noopener noreferrer">
        <div>
          <strong>${escapeHtml(c.label)}</strong>
          <div class="muted-text" style="font-size:0.82rem">${escapeHtml(c.value)}</div>
        </div>
        <span>&nearr;</span>
      </a>`
    )
    .join('');

  updateVisitorStatusUI();
  renderInlineAddButtons();
}

function handleProjectOpen(projectId) {
  const mode = portfolioData?.theme?.visitorGateMode || 'entrance';
  const visitor = getVisitorSession();
  const isOwner = Boolean(getAdminSession());
  if ((mode === 'project' || mode === 'entrance') && !visitor && !isOwner) {
    pendingProjectId = projectId;
    openVisitorModal(true, 'project_detail');
    return;
  }
  openProjectModal(projectId);
}

async function openProjectModal(projectId) {
  const proj = (portfolioData?.projects || []).find((p) => p.id === projectId);
  if (!proj) return;

  const modal = document.getElementById('project-modal');
  const body = document.getElementById('pm-body');
  const thumbSrc = await resolveMediaUrl(safeUrl(proj.thumbnailUrl));
  const galleryUrls = await Promise.all(
    (proj.gallery || []).map((g) => resolveMediaUrl(safeUrl(g)))
  );
  const pdfItems = await Promise.all(
    (proj.pdfs || []).map(async (pdf) => ({
      title: pdf.title || 'Attached PDF / Paper',
      url: await resolveMediaUrl(safeUrl(pdf.url)),
    }))
  );

  body.innerHTML = `
    <div class="modal-badge">${escapeHtml(proj.category || 'Project')} ${proj.period ? '&bull; ' + escapeHtml(proj.period) : ''}</div>
    <h2 id="pm-title" class="modal-title">${escapeHtml(proj.title)}</h2>
    <p class="muted-text">${escapeHtml(proj.summary)}</p>

    ${thumbSrc ? `<img class="pm-hero-img" src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(proj.title)}" />` : ''}

    ${
      galleryUrls.filter(Boolean).length
        ? `<h3 class="card-subtitle" style="margin-top:1.2rem">Project Photos</h3>
           <div class="pm-gallery">
             ${galleryUrls.filter(Boolean).map((u) => `<img src="${escapeHtml(u)}" alt="Project media" />`).join('')}
           </div>`
        : ''
    }

    ${
      pdfItems.filter((p) => p.url).length
        ? `<h3 class="card-subtitle" style="margin-top:1.2rem">PDFs &amp; IEEE / Research Papers</h3>
           <div class="pm-resource-list">
             ${pdfItems
               .filter((p) => p.url)
               .map(
                 (p, idx) => `
               <div class="pm-resource-item">
                 <strong>${escapeHtml(p.title)}</strong>
                 <div style="display:flex;gap:0.5rem">
                   <button type="button" class="btn btn-secondary btn-sm pm-preview-pdf" data-pdf-idx="${idx}">Preview PDF</button>
                   <a class="btn btn-primary btn-sm" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">Open / Download &nearr;</a>
                 </div>
               </div>`
               )
               .join('')}
           </div>
           <div id="pm-pdf-preview-wrap" class="hidden">
             <iframe id="pm-pdf-frame" class="pdf-preview-frame" title="PDF Preview"></iframe>
           </div>`
        : ''
    }

    ${
      (proj.publications || []).filter((pub) => safeUrl(pub.url)).length
        ? `<h3 class="card-subtitle" style="margin-top:1.2rem">Web Publications</h3>
           <div class="pm-resource-list">
             ${(proj.publications || [])
               .filter((pub) => safeUrl(pub.url))
               .map(
                 (pub) => `
               <div class="pm-resource-item">
                 <strong>${escapeHtml(pub.title || 'Web Publication')}</strong>
                 <a class="btn btn-secondary btn-sm" href="${escapeHtml(safeUrl(pub.url))}" target="_blank" rel="noopener noreferrer">Read Publication &nearr;</a>
               </div>`
               )
               .join('')}
           </div>`
        : ''
    }

    ${
      (proj.achievements || []).length
        ? `<h3 class="card-subtitle" style="margin-top:1.2rem">Project Achievements &amp; Certifications</h3>
           <div class="chip-grid">
             ${proj.achievements.map((a) => `<span class="skill-chip">${escapeHtml(a)}</span>`).join('')}
           </div>`
        : ''
    }

    <div class="hero-cta-row" style="margin-top:1.4rem;margin-bottom:0">
      ${safeUrl(proj.liveUrl) ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(safeUrl(proj.liveUrl))}" target="_blank" rel="noopener noreferrer">Live Demo &nearr;</a>` : ''}
      ${safeUrl(proj.repoUrl) ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(safeUrl(proj.repoUrl))}" target="_blank" rel="noopener noreferrer">GitHub Repository &nearr;</a>` : ''}
    </div>
  `;

  body.querySelectorAll('.pm-preview-pdf').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.pdfIdx);
      const item = pdfItems[idx];
      if (!item?.url) return;
      const wrap = document.getElementById('pm-pdf-preview-wrap');
      const frame = document.getElementById('pm-pdf-frame');
      frame.src = item.url;
      wrap.classList.remove('hidden');
    });
  });

  modal.classList.remove('hidden');
}

async function openCompanyCertsModal(issuerName) {
  const items = (portfolioData?.certifications || []).filter(
    (c) => (c.issuer || 'Other').trim() === issuerName
  );
  if (!items.length) return;

  const modal = document.getElementById('project-modal');
  const body = document.getElementById('pm-body');
  const logoRaw = items.find((c) => c.logoUrl)?.logoUrl || '';
  const logoSrc = await resolveMediaUrl(safeUrl(logoRaw));

  const resolvedItems = await Promise.all(
    items.map(async (c) => ({
      ...c,
      imgSrc: await resolveMediaUrl(safeUrl(c.imageUrl)),
      pdfSrc: await resolveMediaUrl(safeUrl(c.pdfUrl)),
      verifyHref: safeUrl(c.verifyUrl),
    }))
  );

  body.innerHTML = `
    <div class="company-badge-row" style="margin-bottom:1rem">
      <div class="inst-logo-box">
        ${logoSrc ? `<img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(issuerName)}" />` : escapeHtml(getInitials(issuerName))}
      </div>
      <div>
        <div class="modal-badge" style="margin-bottom:0.2rem">Verified Organization</div>
        <h2 id="pm-title" class="modal-title" style="margin:0">${escapeHtml(issuerName)}</h2>
      </div>
    </div>
    <p class="muted-text">Click a certificate to preview its PDF, inspect the image, or verify the credential online.</p>
    <div class="pm-resource-list" style="margin-top:1rem">
      ${resolvedItems
        .map(
          (c, idx) => `
        <div class="cms-card" style="padding:1rem">
          <div class="edu-header" style="margin-bottom:0">
            <div>
              ${c.category ? `<span class="badge badge-neutral">${escapeHtml(c.category)}</span>` : ''}
              <h3 style="margin-top:0.4rem">${escapeHtml(c.title)}</h3>
              <p class="muted-text" style="font-size:0.86rem">${escapeHtml(c.date || '')}${c.credentialId ? ` &bull; ID: ${escapeHtml(c.credentialId)}` : ''}</p>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center">
              ${c.verifyHref ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(c.verifyHref)}" target="_blank" rel="noopener noreferrer">Verify Link &nearr;</a>` : ''}
              ${c.pdfSrc ? `<button type="button" class="btn btn-secondary btn-sm cm-preview-pdf" data-cidx="${idx}">Preview PDF</button><a class="btn btn-secondary btn-sm" href="${escapeHtml(c.pdfSrc)}" target="_blank" rel="noopener noreferrer">Open PDF &nearr;</a>` : ''}
            </div>
          </div>
          ${c.imgSrc ? `<img class="cert-thumb" style="margin-top:0.75rem;max-height:220px;object-fit:contain;background:var(--bg-elev)" src="${escapeHtml(c.imgSrc)}" alt="${escapeHtml(c.title)}" />` : ''}
        </div>`
        )
        .join('')}
    </div>
    <div id="cm-pdf-preview-wrap" class="hidden">
      <iframe id="cm-pdf-frame" class="pdf-preview-frame" title="Certificate PDF Preview"></iframe>
    </div>
  `;

  body.querySelectorAll('.cm-preview-pdf').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = resolvedItems[Number(btn.dataset.cidx)];
      if (!item?.pdfSrc) return;
      const wrap = document.getElementById('cm-pdf-preview-wrap');
      const frame = document.getElementById('cm-pdf-frame');
      frame.src = item.pdfSrc;
      wrap.classList.remove('hidden');
      wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });

  modal.classList.remove('hidden');
}

function openVisitorModal(canClose = true, scope = 'site') {
  const modal = document.getElementById('visitor-modal');
  const closeBtn = document.getElementById('vm-close');
  const desc = document.getElementById('vm-desc');
  const titleEl = document.getElementById('vm-title');
  const badgeEl = modal.querySelector('.modal-badge');
  const t = portfolioData?.theme || {};

  closeBtn.classList.toggle('hidden', !canClose);
  if (badgeEl) badgeEl.textContent = t.visitorModalBadge || 'Visitor Access';
  if (titleEl) titleEl.textContent = t.visitorModalTitle || 'Welcome to My Portfolio';
  desc.textContent =
    scope === 'project_detail'
      ? (t.visitorModalProjectPrompt ||
        'Enter your name and email once to explore project photos, PDFs, IEEE papers, and web publications.')
      : (t.visitorModalIntro || 'Enter your name and email to continue to the portfolio.');
  modal.dataset.scope = scope;
  modal.classList.remove('hidden');
}

let pendingAfterLoginAction = null;

function checkVisitorGate() {
  document.body.classList.remove('gate-locked');
  updateVisitorStatusUI();
}

let headlineTimer = null;

function startHeadlineCycle(headlineStr) {
  const el = document.getElementById('hero-headline');
  if (!el) return;
  clearTimeout(headlineTimer);
  const parts = String(headlineStr || '')
    .split(/[•|]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length <= 1) {
    el.textContent = headlineStr;
    return;
  }

  let phraseIdx = 0;
  el.textContent = parts[0];
  el.classList.remove('is-exiting', 'is-entering');

  function nextPhrase() {
    el.classList.add('is-exiting');
    headlineTimer = setTimeout(() => {
      phraseIdx = (phraseIdx + 1) % parts.length;
      el.textContent = parts[phraseIdx];
      el.classList.remove('is-exiting');
      el.classList.add('is-entering');
      void el.offsetWidth;
      requestAnimationFrame(() => {
        el.classList.remove('is-entering');
      });
      headlineTimer = setTimeout(nextPhrase, 2800);
    }, 440);
  }

  headlineTimer = setTimeout(nextPhrase, 2800);
}

function revealPortfolioAndScroll(targetId = 'about') {
  const home = document.getElementById('home');
  const inner = document.getElementById('portfolio-inner');
  const allInnerSections = inner ? Array.from(inner.querySelectorAll(':scope > section.section')) : [];

  document.querySelectorAll('#nav-links a').forEach((a) => {
    a.classList.toggle('active', a.getAttribute('href') === `#${targetId}`);
  });

  if (targetId === 'home') {
    home?.classList.remove('hidden');
    inner?.classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  home?.classList.add('hidden');
  inner?.classList.remove('hidden');
  allInnerSections.forEach((sec) => {
    const isTarget = sec.id === targetId;
    sec.classList.toggle('hidden', !isTarget);
    sec.classList.remove('section-enter');
    if (isTarget) {
      void sec.offsetWidth;
      sec.classList.add('section-enter');
    }
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function initHero3DVisualization() {
  // Modernistic mouse-reactive Peacock Dot-Matrix + Radial Cursor Spotlight
  const canvas = document.getElementById('peacock-silk-canvas');
  const portrait = document.getElementById('hero-portrait-frame');

  portrait?.addEventListener('mousemove', (e) => {
    const rect = portrait.getBoundingClientRect();
    const rx = ((e.clientY - rect.top) / rect.height - 0.5) * -7;
    const ry = ((e.clientX - rect.left) / rect.width - 0.5) * 7;
    portrait.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg)`;
  });
  portrait?.addEventListener('mouseleave', () => {
    portrait.style.transform = '';
  });

  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let w = 0;
  let h = 0;
  let targetX = -9999;
  let targetY = -9999;
  let curX = 0;
  let curY = 0;
  let hasMouse = false;
  let tick = 0;

  const resize = () => {
    w = canvas.width = canvas.offsetWidth || window.innerWidth;
    h = canvas.height = canvas.offsetHeight || window.innerHeight;
    if (!hasMouse) {
      curX = w * 0.65;
      curY = h * 0.42;
      targetX = curX;
      targetY = curY;
    }
  };
  resize();
  window.addEventListener('resize', resize);

  window.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    targetX = e.clientX - rect.left;
    targetY = e.clientY - rect.top;
    hasMouse = true;
  });

  function draw() {
    tick += 0.015;
    curX += (targetX - curX) * 0.08;
    curY += (targetY - curY) * 0.08;

    ctx.clearRect(0, 0, w, h);

    // Subtle peacock spotlight following cursor
    const spotlight = ctx.createRadialGradient(curX, curY, 10, curX, curY, 320);
    spotlight.addColorStop(0, 'rgba(20, 184, 166, 0.14)');
    spotlight.addColorStop(0.5, 'rgba(56, 189, 248, 0.06)');
    spotlight.addColorStop(1, 'transparent');
    ctx.fillStyle = spotlight;
    ctx.fillRect(0, 0, w, h);

    // Architectural dot matrix reacting smoothly near cursor
    const spacing = 36;
    const radiusInfluence = 210;
    for (let x = spacing * 0.5; x < w; x += spacing) {
      for (let y = spacing * 0.5; y < h; y += spacing) {
        const dx = x - curX;
        const dy = y - curY;
        const dist = Math.hypot(dx, dy);
        const factor = Math.max(0, 1 - dist / radiusInfluence);
        const wave = Math.sin(x * 0.012 + y * 0.012 - tick) * 0.5 + 0.5;
        const alpha = 0.08 + factor * 0.45 + wave * 0.04;
        const r = 1.15 + factor * 1.9;
        const shiftX = factor * (dx / Math.max(dist, 1)) * -4;
        const shiftY = factor * (dy / Math.max(dist, 1)) * -4;

        ctx.fillStyle = factor > 0.35
          ? `rgba(56, 189, 248, ${alpha.toFixed(3)})`
          : `rgba(20, 184, 166, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x + shiftX, y + shiftY, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

async function bootstrap() {
  const data = await loadPortfolioData();
  await renderPortfolio(data);

  // Serial navigation bar & Explore gate
  const navLinks = document.getElementById('nav-links');
  navLinks?.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', (e) => {
      const targetId = a.getAttribute('href')?.replace('#', '');
      if (targetId) {
        e.preventDefault();
        revealPortfolioAndScroll(targetId);
      }
    });
  });

  document.getElementById('nav-brand')?.addEventListener('click', (e) => {
    if (e.detail < 3) {
      e.preventDefault();
      revealPortfolioAndScroll('home');
    }
  });

  document.getElementById('explore-portfolio-btn')?.addEventListener('click', () => {
    const mode = portfolioData?.theme?.visitorGateMode || 'entrance';
    const isSignedIn = Boolean(getVisitorSession() || getAdminSession());
    if (mode !== 'optional' && !isSignedIn) {
      pendingAfterLoginAction = () => revealPortfolioAndScroll('about');
      openVisitorModal(true, 'explore');
      return;
    }
    revealPortfolioAndScroll('about');
  });

  // Project modal close
  const projectModal = document.getElementById('project-modal');
  document.getElementById('pm-close').addEventListener('click', () => {
    projectModal.classList.add('hidden');
  });
  projectModal.addEventListener('click', (e) => {
    if (e.target === projectModal) projectModal.classList.add('hidden');
  });

  // Visitor logout & modal triggers
  const handleVisitorLogout = () => {
    signOutVisitor();
    updateVisitorStatusUI();
    revealPortfolioAndScroll('home');
    showToast('Signed out.');
  };
  document.getElementById('visitor-logout-btn')?.addEventListener('click', handleVisitorLogout);
  document.getElementById('footer-visitor-btn')?.addEventListener('click', handleVisitorLogout);
  document.getElementById('vm-close').addEventListener('click', () => {
    document.getElementById('visitor-modal').classList.add('hidden');
    pendingProjectId = null;
    pendingAfterLoginAction = null;
  });

  document.getElementById('visitor-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('visitor-name').value;
    const email = document.getElementById('visitor-email').value;
    const feedback = document.getElementById('visitor-feedback');
    const scope = document.getElementById('visitor-modal').dataset.scope || 'site';
    try {
      await registerVisitor({ name, email, scope });
      feedback.textContent = '';
      document.body.classList.remove('gate-locked');
      document.getElementById('visitor-modal').classList.add('hidden');
      updateVisitorStatusUI();
      showToast(`Welcome, ${name.trim()}!`);
      if (pendingAfterLoginAction) {
        const fn = pendingAfterLoginAction;
        pendingAfterLoginAction = null;
        fn();
      } else if (pendingProjectId) {
        const pid = pendingProjectId;
        pendingProjectId = null;
        openProjectModal(pid);
      }
    } catch (err) {
      feedback.textContent = err.message || 'Could not sign in.';
    }
  });

  // Contact form
  document.getElementById('contact-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('contact-feedback');
    try {
      await submitContactMessage({
        name: document.getElementById('contact-name').value,
        email: document.getElementById('contact-email').value,
        subject: document.getElementById('contact-subject').value,
        message: document.getElementById('contact-message').value,
      });
      e.target.reset();
      feedback.textContent = 'Message sent! Thank you for reaching out.';
      showToast('Message delivered.');
    } catch (err) {
      feedback.textContent = err.message || 'Could not send message.';
    }
  });

  // Admin CMS init & buttons
  initAdminCms({
    getData: () => portfolioData,
    onDataUpdated: async (updated) => {
      await renderPortfolio(updated);
    },
    onAuthChanged: () => {
      renderInlineAddButtons();
      updateVisitorStatusUI();
      if (getAdminSession()) {
        document.body.classList.remove('gate-locked');
        document.getElementById('visitor-modal').classList.add('hidden');
      }
    },
  });

  // Hidden Owner CMS triggers: #admin URL hash, Ctrl+Shift+A, or triple-click brand dot
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      openAdminModal('profile');
    }
  });
  let brandClicks = 0;
  let brandTimer = null;
  document.getElementById('nav-brand')?.addEventListener('click', (e) => {
    brandClicks += 1;
    clearTimeout(brandTimer);
    brandTimer = setTimeout(() => {
      brandClicks = 0;
    }, 800);
    if (brandClicks >= 3) {
      e.preventDefault();
      brandClicks = 0;
      openAdminModal('profile');
    }
  });
  window.addEventListener('hashchange', () => {
    if (window.location.hash === '#admin') openAdminModal('profile');
  });

  initHero3DVisualization();

  if (window.location.hash === '#admin') {
    openAdminModal('profile');
  } else {
    checkVisitorGate();
  }
}

bootstrap();

import { FONT_OPTIONS, THEME_PRESETS } from './default-data.js';
import { isSupabaseConfigured } from './supabase-config.js';
import {
  savePortfolioData,
  uploadMediaFile,
  resolveMediaUrl,
  signInAdmin,
  getAdminSession,
  signOutAdmin,
  fetchVisitorLogs,
  fetchContactMessages,
} from './store.js';
import { escapeHtml, applyTheme, showToast } from './app.js';

let ctx = null;
let draftData = null;
let activeTab = 'profile';
let dirty = false;

const TAB_TITLES = {
  profile: 'Home & About Me',
  education: 'Education (Previous & Pursuing)',
  internships: 'Internships & Documents',
  projects: 'Projects, Photos, PDFs & IEEE Papers',
  certifications: 'Verified Certifications',
  hackathons: 'Hackathons & Ideathons',
  mentors: 'My Inspirations & Mentors',
  theme: 'Fonts, Colors & Visitor Gate Studio',
  visitors: 'Visitor Log & Contact Messages',
};

function markDirty() {
  dirty = true;
  const status = document.getElementById('admin-save-status');
  if (status) status.textContent = 'Unsaved changes — click Save & Publish';
}

function setSavedStatus(msg = 'All changes saved & live') {
  dirty = false;
  const status = document.getElementById('admin-save-status');
  if (status) status.textContent = msg;
}

export function initAdminCms(callbacks) {
  ctx = callbacks;

  const envPill = document.getElementById('admin-env-pill');
  const hint = document.getElementById('admin-mode-hint');
  if (isSupabaseConfigured()) {
    envPill.textContent = 'Supabase Live';
    hint.textContent = 'Sign in with your configured owner email and password to manage your live GitHub Pages portfolio.';
  } else {
    envPill.textContent = 'Local Preview';
    hint.textContent = 'Local Preview Mode active (browser storage). Demo login: admin@portfolio.local / admin123. Connect Supabase in js/supabase-config.js before publishing live.';
  }

  document.getElementById('admin-login-close').addEventListener('click', closeAdminModal);
  document.getElementById('cms-close-btn').addEventListener('click', closeAdminModal);

  document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('admin-email').value;
    const password = document.getElementById('admin-password').value;
    const feedback = document.getElementById('admin-login-feedback');
    try {
      await signInAdmin(email, password);
      feedback.textContent = '';
      showStudio();
      ctx?.onAuthChanged?.();
      showToast('Signed in to Owner CMS');
    } catch (err) {
      feedback.textContent = err.message || 'Sign-in failed';
    }
  });

  document.getElementById('cms-logout-btn').addEventListener('click', () => {
    signOutAdmin();
    ctx?.onAuthChanged?.();
    closeAdminModal();
    showToast('Signed out of Owner CMS');
  });

  document.getElementById('cms-save-btn').addEventListener('click', saveDraft);

  document.getElementById('cms-export-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(draftData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'portfolio-config.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('cms-import-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      draftData = parsed;
      await saveDraft();
      renderActiveTab();
      showToast('Imported config.json!');
    } catch {
      showToast('Invalid JSON file.');
    }
    e.target.value = '';
  });

  document.querySelectorAll('#admin-nav .admin-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      document.querySelectorAll('#admin-nav .admin-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderActiveTab();
    });
  });
}

export function openAdminModal(tab = 'profile', addItemImmediately = false) {
  draftData = JSON.parse(JSON.stringify(ctx.getData()));
  activeTab = tab;
  document.querySelectorAll('#admin-nav .admin-tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === activeTab);
  });
  document.getElementById('admin-overlay').classList.remove('hidden');

  if (getAdminSession()) {
    showStudio();
    if (addItemImmediately) {
      addNewItemForTab(tab);
    }
  } else {
    document.getElementById('admin-login-view').classList.remove('hidden');
    document.getElementById('admin-studio-view').classList.add('hidden');
  }
}

function closeAdminModal() {
  document.getElementById('admin-overlay').classList.add('hidden');
}

function showStudio() {
  document.getElementById('admin-login-view').classList.add('hidden');
  document.getElementById('admin-studio-view').classList.remove('hidden');
  renderActiveTab();
}

async function saveDraft() {
  try {
    const saved = await savePortfolioData(draftData);
    draftData = JSON.parse(JSON.stringify(saved));
    await ctx.onDataUpdated(saved);
    setSavedStatus('Published to portfolio');
    showToast('Changes saved & published!');
  } catch (err) {
    showToast(err.message || 'Save failed');
  }
}

function addNewItemForTab(tab) {
  const id = `${tab}_${Date.now()}`;
  if (tab === 'education') {
    draftData.education.unshift({
      id,
      status: 'Currently Pursuing',
      institution: '',
      degree: '',
      period: '',
      grade: '',
      highlights: '',
    });
  } else if (tab === 'internships') {
    draftData.internships = draftData.internships || [];
    draftData.internships.unshift({
      id,
      role: 'New Internship',
      company: '',
      logoUrl: '',
      period: '',
      mode: 'Onsite / Remote',
      summary: '',
      offerLetterUrl: '',
      recommendationLetterUrl: '',
      certificateUrl: '',
      reportCardUrl: '',
      extraDocs: [],
    });
  } else if (tab === 'projects') {
    draftData.projects.unshift({
      id,
      title: 'New Project',
      category: 'Software / Research',
      period: String(new Date().getFullYear()),
      summary: '',
      tags: [],
      thumbnailUrl: '',
      cardAccent: '',
      gallery: [],
      pdfs: [],
      publications: [],
      achievements: [],
      liveUrl: '',
      repoUrl: '',
    });
  } else if (tab === 'certifications') {
    draftData.certifications.unshift({
      id,
      title: 'New Certification',
      issuer: '',
      date: '',
      credentialId: '',
      verifyUrl: '',
      imageUrl: '',
      pdfUrl: '',
    });
  } else if (tab === 'hackathons') {
    draftData.hackathons.unshift({
      id,
      type: 'Hackathon',
      eventName: 'New Event',
      date: '',
      role: '',
      award: '',
      summary: '',
      projectLink: '',
      imageUrl: '',
    });
  } else if (tab === 'mentors') {
    draftData.mentors.unshift({
      id,
      name: 'New Mentor',
      role: '',
      photoUrl: '',
      note: '',
      profileUrl: '',
    });
  }
  markDirty();
  renderActiveTab();
}

async function renderActiveTab() {
  document.getElementById('admin-panel-title').textContent = TAB_TITLES[activeTab] || 'CMS';
  const container = document.getElementById('admin-content');
  container.innerHTML = '';

  if (activeTab === 'profile') await renderProfileTab(container);
  else if (activeTab === 'education') await renderEducationTab(container);
  else if (activeTab === 'internships') await renderInternshipsTab(container);
  else if (activeTab === 'projects') await renderProjectsTab(container);
  else if (activeTab === 'certifications') await renderCertificationsTab(container);
  else if (activeTab === 'hackathons') renderHackathonsTab(container);
  else if (activeTab === 'mentors') await renderMentorsTab(container);
  else if (activeTab === 'theme') renderThemeTab(container);
  else if (activeTab === 'visitors') await renderVisitorsTab(container);
}

async function renderProfileTab(container) {
  const p = draftData.profile;
  const avatarPreview = await resolveMediaUrl(p.avatarUrl);
  container.innerHTML = `
    <div class="cms-card">
      <h3>Home Hero &amp; Portrait</h3>
      <div class="cms-upload-row">
        ${avatarPreview ? `<img class="cms-thumb-preview" src="${escapeHtml(avatarPreview)}" alt="Avatar" />` : ''}
        <label class="btn btn-secondary btn-sm file-btn">
          Upload Profile Photo
          <input type="file" id="cms-avatar-file" accept="image/*" hidden />
        </label>
        <input type="url" id="cms-avatar-url" value="${escapeHtml(p.avatarUrl || '')}" placeholder="Or paste image URL" style="max-width:340px" />
      </div>
      <div class="form-row">
        <label><span>Navbar Brand Title</span><input id="p-brand" value="${escapeHtml(p.brandName || '')}" /></label>
        <label><span>Status Badge</span><input id="p-badge" value="${escapeHtml(p.badge || '')}" /></label>
      </div>
      <div class="form-row">
        <label><span>Your Full Name</span><input id="p-name" value="${escapeHtml(p.name || '')}" /></label>
        <label><span>Headline / Cycling Roles (separate with •)</span><input id="p-headline" value="${escapeHtml(p.headline || '')}" /></label>
      </div>
      <div class="form-row">
        <label><span>Show Live Scrolling Top Banner?</span>
          <select id="p-banner-on">
            <option value="true" ${p.liveBannerEnabled !== false ? 'selected' : ''}>Enabled</option>
            <option value="false" ${p.liveBannerEnabled === false ? 'selected' : ''}>Hidden</option>
          </select>
        </label>
        <label><span>Live Top Banner Text</span><input id="p-banner-text" value="${escapeHtml(p.liveBannerText || '')}" placeholder="Latest announcements, achievements, or live updates..." /></label>
      </div>
      <label><span>Hero Short Intro</span><textarea id="p-intro" rows="2">${escapeHtml(p.intro || '')}</textarea></label>
      <label><span>About Me Bio</span><textarea id="p-bio" rows="4">${escapeHtml(p.aboutBio || '')}</textarea></label>
      <label><span>Skills (comma separated)</span><input id="p-skills" value="${escapeHtml((p.skills || []).join(', '))}" /></label>
    </div>

    <div class="cms-card">
      <h3>Contact &amp; Social Links (LinkedIn, GitHub, etc.)</h3>
      <div class="form-row">
        <label><span>Contact Email</span><input id="p-email" value="${escapeHtml(p.email || '')}" /></label>
        <label><span>Contact Subtitle</span><input id="p-csub" value="${escapeHtml(p.contactSubtitle || '')}" /></label>
      </div>
      <div id="p-socials-list" class="stack-form"></div>
      <button type="button" class="btn btn-secondary btn-sm" id="p-add-social">+ Add Social Link</button>
    </div>
  `;

  container.querySelector('#cms-avatar-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    p.avatarUrl = await uploadMediaFile(file, 'avatars');
    markDirty();
    renderActiveTab();
  });

  const bind = (id, fn) => {
    container.querySelector(`#${id}`).addEventListener('input', (e) => {
      fn(e.target.value);
      markDirty();
    });
  };
  bind('cms-avatar-url', (v) => (p.avatarUrl = v));
  bind('p-brand', (v) => (p.brandName = v));
  bind('p-badge', (v) => (p.badge = v));
  bind('p-name', (v) => (p.name = v));
  bind('p-headline', (v) => (p.headline = v));
  bind('p-banner-text', (v) => (p.liveBannerText = v));
  container.querySelector('#p-banner-on').addEventListener('change', (e) => {
    p.liveBannerEnabled = e.target.value === 'true';
    markDirty();
  });
  bind('p-intro', (v) => (p.intro = v));
  bind('p-bio', (v) => (p.aboutBio = v));
  bind('p-skills', (v) => (p.skills = v.split(',').map((s) => s.trim()).filter(Boolean)));
  bind('p-email', (v) => (p.email = v));
  bind('p-csub', (v) => (p.contactSubtitle = v));

  const renderSocials = () => {
    const list = container.querySelector('#p-socials-list');
    list.innerHTML = (p.socials || [])
      .map(
        (s, i) => `
      <div class="form-row" style="grid-template-columns:1fr 2fr auto;align-items:end">
        <label><span>Platform</span><input data-si="${i}" data-sk="label" value="${escapeHtml(s.label || '')}" placeholder="LinkedIn" /></label>
        <label><span>URL</span><input data-si="${i}" data-sk="url" value="${escapeHtml(s.url || '')}" placeholder="https://linkedin.com/in/..." /></label>
        <button type="button" class="btn btn-danger btn-sm" data-sdel="${i}">Remove</button>
      </div>`
      )
      .join('');
    list.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        p.socials[Number(e.target.dataset.si)][e.target.dataset.sk] = e.target.value;
        markDirty();
      });
    });
    list.querySelectorAll('[data-sdel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        p.socials.splice(Number(btn.dataset.sdel), 1);
        markDirty();
        renderSocials();
      });
    });
  };
  renderSocials();
  container.querySelector('#p-add-social').addEventListener('click', () => {
    p.socials.push({ label: 'Website', url: 'https://' });
    markDirty();
    renderSocials();
  });
}

async function renderEducationTab(container) {
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center">
      <p class="muted-text">Manage previous schooling and your currently pursuing degree, including school &amp; college logos.</p>
      <button type="button" class="btn btn-primary btn-sm" id="edu-add-btn">+ Add Education</button>
    </div>
    <div id="edu-items" class="stack-form"></div>
  `;
  container.querySelector('#edu-add-btn').addEventListener('click', () => addNewItemForTab('education'));

  const list = container.querySelector('#edu-items');
  const cards = await Promise.all(
    (draftData.education || []).map(async (ed, i) => {
      const logo = await resolveMediaUrl(ed.logoUrl);
      return `
      <div class="cms-card">
        <div class="cms-item-header">
          <strong>${escapeHtml(ed.degree || 'Education Entry')}</strong>
          <button type="button" class="btn btn-danger btn-sm" data-del="${i}">Delete</button>
        </div>
        <div class="cms-upload-row">
          ${logo ? `<img class="cms-thumb-preview" src="${escapeHtml(logo)}" alt="Institution logo" style="object-fit:contain;background:#fff" />` : ''}
          <label class="btn btn-secondary btn-sm file-btn">Upload School / College Logo<input type="file" accept="image/*" data-elogo="${i}" hidden /></label>
          <input type="url" data-i="${i}" data-k="logoUrl" value="${escapeHtml(ed.logoUrl || '')}" placeholder="Or paste logo URL" style="max-width:300px" />
        </div>
        <div class="form-row">
          <label><span>Status</span>
            <select data-i="${i}" data-k="status">
              <option value="Currently Pursuing" ${ed.status === 'Currently Pursuing' ? 'selected' : ''}>Currently Pursuing</option>
              <option value="Previous Education" ${ed.status === 'Previous Education' ? 'selected' : ''}>Previous Education</option>
            </select>
          </label>
          <label><span>Period</span><input data-i="${i}" data-k="period" value="${escapeHtml(ed.period || '')}" placeholder="2025 – Present" /></label>
        </div>
        <div class="form-row">
          <label><span>Degree / Program</span><input data-i="${i}" data-k="degree" value="${escapeHtml(ed.degree || '')}" /></label>
          <label><span>Institution</span><input data-i="${i}" data-k="institution" value="${escapeHtml(ed.institution || '')}" /></label>
        </div>
        <div class="form-row">
          <label><span>Grade / CGPA</span><input data-i="${i}" data-k="grade" value="${escapeHtml(ed.grade || '')}" /></label>
          <label><span>Highlights</span><input data-i="${i}" data-k="highlights" value="${escapeHtml(ed.highlights || '')}" /></label>
        </div>
      </div>`;
    })
  );
  list.innerHTML = cards.join('');

  list.querySelectorAll('input:not([type="file"]), select').forEach((el) => {
    el.addEventListener('input', (e) => {
      draftData.education[Number(e.target.dataset.i)][e.target.dataset.k] = e.target.value;
      markDirty();
    });
  });
  list.querySelectorAll('[data-elogo]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      draftData.education[Number(e.target.dataset.elogo)].logoUrl = await uploadMediaFile(file, 'education-logos');
      markDirty();
      renderActiveTab();
      showToast('Institution logo uploaded!');
    });
  });
  list.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftData.education.splice(Number(btn.dataset.del), 1);
      markDirty();
      renderActiveTab();
    });
  });
}

async function renderInternshipsTab(container) {
  draftData.internships = draftData.internships || [];
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center">
      <p class="muted-text">Add or delete internships, upload Company Logos, Offer Letters, Recommendation Letters, Certificates, and Report Cards.</p>
      <button type="button" class="btn btn-primary btn-sm" id="intern-add-btn">+ Add Internship</button>
    </div>
    <div id="intern-items" class="stack-form"></div>
  `;
  container.querySelector('#intern-add-btn').addEventListener('click', () => addNewItemForTab('internships'));

  const list = container.querySelector('#intern-items');
  const cards = await Promise.all(
    draftData.internships.map(async (it, i) => {
      const logo = await resolveMediaUrl(it.logoUrl);
      return `
      <div class="cms-card">
        <div class="cms-item-header">
          <strong>${escapeHtml(it.role || 'Internship')}</strong>
          <button type="button" class="btn btn-danger btn-sm" data-idel="${i}">Delete Internship</button>
        </div>
        <div class="cms-upload-row">
          ${logo ? `<img class="cms-thumb-preview" src="${escapeHtml(logo)}" alt="Company logo" style="object-fit:contain;background:#fff" />` : ''}
          <label class="btn btn-secondary btn-sm file-btn">Upload Company Logo<input type="file" accept="image/*" data-ilogo="${i}" hidden /></label>
          <input type="url" data-ii="${i}" data-ik="logoUrl" value="${escapeHtml(it.logoUrl || '')}" placeholder="Or paste company logo URL" style="max-width:300px" />
        </div>
        <div class="form-row">
        <label><span>Role / Title</span><input data-ii="${i}" data-ik="role" value="${escapeHtml(it.role || '')}" /></label>
        <label><span>Company / Organization</span><input data-ii="${i}" data-ik="company" value="${escapeHtml(it.company || '')}" /></label>
      </div>
      <div class="form-row">
        <label><span>Period</span><input data-ii="${i}" data-ik="period" value="${escapeHtml(it.period || '')}" placeholder="May 2025 – Jul 2025" /></label>
        <label><span>Mode / Location</span><input data-ii="${i}" data-ik="mode" value="${escapeHtml(it.mode || '')}" placeholder="Remote / Hybrid / Onsite" /></label>
      </div>
      <label><span>Work Summary</span><textarea data-ii="${i}" data-ik="summary" rows="2">${escapeHtml(it.summary || '')}</textarea></label>

      <div class="form-row">
        <label><span>Offer Letter URL</span>
          <input data-ii="${i}" data-ik="offerLetterUrl" value="${escapeHtml(it.offerLetterUrl || '')}" placeholder="Upload below or paste URL" />
        </label>
        <label><span>Recommendation Letter URL</span>
          <input data-ii="${i}" data-ik="recommendationLetterUrl" value="${escapeHtml(it.recommendationLetterUrl || '')}" placeholder="Upload below or paste URL" />
        </label>
      </div>
      <div class="form-row">
        <label><span>Completion Certificate URL</span>
          <input data-ii="${i}" data-ik="certificateUrl" value="${escapeHtml(it.certificateUrl || '')}" placeholder="Upload below or paste URL" />
        </label>
        <label><span>Result / Report Card URL</span>
          <input data-ii="${i}" data-ik="reportCardUrl" value="${escapeHtml(it.reportCardUrl || '')}" placeholder="Upload below or paste URL" />
        </label>
      </div>

      <div class="cms-upload-row">
        <label class="btn btn-secondary btn-sm file-btn">Upload Offer Letter<input type="file" accept="application/pdf,image/*" data-iup="${i}" data-ifield="offerLetterUrl" hidden /></label>
        <label class="btn btn-secondary btn-sm file-btn">Upload Recommendation<input type="file" accept="application/pdf,image/*" data-iup="${i}" data-ifield="recommendationLetterUrl" hidden /></label>
        <label class="btn btn-secondary btn-sm file-btn">Upload Certificate<input type="file" accept="application/pdf,image/*" data-iup="${i}" data-ifield="certificateUrl" hidden /></label>
        <label class="btn btn-secondary btn-sm file-btn">Upload Report Card<input type="file" accept="application/pdf,image/*" data-iup="${i}" data-ifield="reportCardUrl" hidden /></label>
        <label class="btn btn-secondary btn-sm file-btn">+ Extra Document (${(it.extraDocs || []).length})<input type="file" accept="application/pdf,image/*" data-iextra="${i}" hidden /></label>
      </div>

      ${(it.extraDocs || [])
        .map(
          (doc, j) => `
        <div class="form-row" style="grid-template-columns:1fr 1.5fr auto;align-items:end">
          <label><span>Document Title</span><input data-iedoc-i="${i}" data-iedoc-j="${j}" data-iedoc-k="label" value="${escapeHtml(doc.label || '')}" /></label>
          <label><span>URL / Ref</span><input data-iedoc-i="${i}" data-iedoc-j="${j}" data-iedoc-k="url" value="${escapeHtml(doc.url || '')}" /></label>
          <button type="button" class="btn btn-danger btn-sm" data-iedoc-del="${i}:${j}">Remove</button>
        </div>`
        )
        .join('')}
    </div>`;
    })
  );
  list.innerHTML = cards.join('');

  list.querySelectorAll('[data-ilogo]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      draftData.internships[Number(e.target.dataset.ilogo)].logoUrl = await uploadMediaFile(file, 'internship-logos');
      markDirty();
      renderActiveTab();
      showToast('Company logo uploaded!');
    });
  });

  list.querySelectorAll('[data-ii]').forEach((el) => {
    el.addEventListener('input', (e) => {
      draftData.internships[Number(e.target.dataset.ii)][e.target.dataset.ik] = e.target.value;
      markDirty();
    });
  });
  list.querySelectorAll('[data-iup]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const idx = Number(e.target.dataset.iup);
      const field = e.target.dataset.ifield;
      draftData.internships[idx][field] = await uploadMediaFile(file, 'internships');
      markDirty();
      renderActiveTab();
      showToast('Internship document uploaded!');
    });
  });
  list.querySelectorAll('[data-iextra]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const idx = Number(e.target.dataset.iextra);
      draftData.internships[idx].extraDocs = draftData.internships[idx].extraDocs || [];
      draftData.internships[idx].extraDocs.push({
        label: file.name,
        url: await uploadMediaFile(file, 'internships'),
      });
      markDirty();
      renderActiveTab();
      showToast('Extra document uploaded!');
    });
  });
  list.querySelectorAll('[data-iedoc-i]').forEach((el) => {
    el.addEventListener('input', (e) => {
      const i = Number(e.target.dataset.iedocI);
      const j = Number(e.target.dataset.iedocJ);
      draftData.internships[i].extraDocs[j][e.target.dataset.iedocK] = e.target.value;
      markDirty();
    });
  });
  list.querySelectorAll('[data-iedoc-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [i, j] = btn.dataset.iedocDel.split(':').map(Number);
      draftData.internships[i].extraDocs.splice(j, 1);
      markDirty();
      renderActiveTab();
    });
  });
  list.querySelectorAll('[data-idel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftData.internships.splice(Number(btn.dataset.idel), 1);
      markDirty();
      renderActiveTab();
    });
  });
}

async function renderProjectsTab(container) {
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center">
      <p class="muted-text">Each project has its own thumbnail/DP, custom accent style, gallery photos, PDFs / IEEE papers, web publications, and achievements.</p>
      <button type="button" class="btn btn-primary btn-sm" id="proj-add-btn">+ Add Project</button>
    </div>
    <div id="proj-items" class="stack-form"></div>
  `;
  container.querySelector('#proj-add-btn').addEventListener('click', () => addNewItemForTab('projects'));

  const list = container.querySelector('#proj-items');
  const cards = await Promise.all(
    (draftData.projects || []).map(async (p, i) => {
      const thumb = await resolveMediaUrl(p.thumbnailUrl);
      return `
      <div class="cms-card">
        <div class="cms-item-header">
          <strong>${escapeHtml(p.title || 'Project')}</strong>
          <button type="button" class="btn btn-danger btn-sm" data-pdel="${i}">Delete Project</button>
        </div>

        <div class="cms-upload-row">
          ${thumb ? `<img class="cms-thumb-preview" src="${escapeHtml(thumb)}" alt="Thumbnail" />` : ''}
          <label class="btn btn-secondary btn-sm file-btn">
            Upload Thumbnail / DP
            <input type="file" accept="image/*" data-pthumb="${i}" hidden />
          </label>
          <input type="url" data-pi="${i}" data-pk="thumbnailUrl" value="${escapeHtml(p.thumbnailUrl || '')}" placeholder="Or thumbnail URL" style="max-width:260px" />
          <label style="flex-direction:row;align-items:center;gap:0.4rem">
            <span>Card Accent</span>
            <input type="color" data-pi="${i}" data-pk="cardAccent" value="${escapeHtml(p.cardAccent || '#14b8a6')}" style="width:46px;padding:2px;height:34px" />
          </label>
        </div>

        <div class="form-row">
          <label><span>Title</span><input data-pi="${i}" data-pk="title" value="${escapeHtml(p.title || '')}" /></label>
          <label><span>Category</span><input data-pi="${i}" data-pk="category" value="${escapeHtml(p.category || '')}" /></label>
        </div>
        <div class="form-row">
          <label><span>Period / Year</span><input data-pi="${i}" data-pk="period" value="${escapeHtml(p.period || '')}" /></label>
          <label><span>Tags (comma separated)</span><input data-ptags="${i}" value="${escapeHtml((p.tags || []).join(', '))}" /></label>
        </div>
        <label><span>Description</span><textarea data-pi="${i}" data-pk="summary" rows="2">${escapeHtml(p.summary || '')}</textarea></label>
        <div class="form-row">
          <label><span>Live Demo URL</span><input data-pi="${i}" data-pk="liveUrl" value="${escapeHtml(p.liveUrl || '')}" placeholder="https://..." /></label>
          <label><span>GitHub Repo URL</span><input data-pi="${i}" data-pk="repoUrl" value="${escapeHtml(p.repoUrl || '')}" placeholder="https://github.com/..." /></label>
        </div>
        <label><span>Project Achievements / Certs (comma separated)</span>
          <input data-pach="${i}" value="${escapeHtml((p.achievements || []).join(', '))}" placeholder="Best Paper Award, Published at IEEE..." />
        </label>

        <div style="border-top:1px solid var(--border);padding-top:0.75rem">
          <div class="cms-upload-row">
            <strong>PDFs &amp; IEEE Papers (${(p.pdfs || []).length})</strong>
            <label class="btn btn-secondary btn-sm file-btn">
              + Upload PDF / Paper
              <input type="file" accept="application/pdf" data-ppdf-up="${i}" hidden />
            </label>
            <button type="button" class="btn btn-secondary btn-sm" data-ppdf-link="${i}">+ Add PDF Link</button>
          </div>
          ${(p.pdfs || [])
            .map(
              (pdf, j) => `
            <div class="form-row" style="grid-template-columns:1fr 1.5fr auto;margin-top:0.5rem;align-items:end">
              <label><span>Paper / PDF Title</span><input data-pdf-pi="${i}" data-pdf-j="${j}" data-pdf-k="title" value="${escapeHtml(pdf.title || '')}" /></label>
              <label><span>PDF URL / Storage Ref</span><input data-pdf-pi="${i}" data-pdf-j="${j}" data-pdf-k="url" value="${escapeHtml(pdf.url || '')}" /></label>
              <button type="button" class="btn btn-danger btn-sm" data-pdf-del="${i}:${j}">Remove</button>
            </div>`
            )
            .join('')}
        </div>

        <div style="border-top:1px solid var(--border);padding-top:0.75rem">
          <div class="cms-upload-row">
            <strong>Web Publications (${(p.publications || []).length})</strong>
            <button type="button" class="btn btn-secondary btn-sm" data-ppub-add="${i}">+ Add Web Publication</button>
            <label class="btn btn-secondary btn-sm file-btn">
              + Upload Gallery Photo (${(p.gallery || []).length})
              <input type="file" accept="image/*" data-pgal-up="${i}" hidden />
            </label>
          </div>
          ${(p.publications || [])
            .map(
              (pub, j) => `
            <div class="form-row" style="grid-template-columns:1fr 1.5fr auto;margin-top:0.5rem;align-items:end">
              <label><span>Publication Title</span><input data-pub-pi="${i}" data-pub-j="${j}" data-pub-k="title" value="${escapeHtml(pub.title || '')}" /></label>
              <label><span>Publication URL</span><input data-pub-pi="${i}" data-pub-j="${j}" data-pub-k="url" value="${escapeHtml(pub.url || '')}" /></label>
              <button type="button" class="btn btn-danger btn-sm" data-pub-del="${i}:${j}">Remove</button>
            </div>`
            )
            .join('')}
        </div>
      </div>`;
    })
  );
  list.innerHTML = cards.join('');

  list.querySelectorAll('[data-pi]').forEach((el) => {
    el.addEventListener('input', (e) => {
      draftData.projects[Number(e.target.dataset.pi)][e.target.dataset.pk] = e.target.value;
      markDirty();
    });
  });
  list.querySelectorAll('[data-ptags]').forEach((el) => {
    el.addEventListener('input', (e) => {
      draftData.projects[Number(e.target.dataset.ptags)].tags = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
      markDirty();
    });
  });
  list.querySelectorAll('[data-pach]').forEach((el) => {
    el.addEventListener('input', (e) => {
      draftData.projects[Number(e.target.dataset.pach)].achievements = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
      markDirty();
    });
  });
  list.querySelectorAll('[data-pthumb]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      draftData.projects[Number(e.target.dataset.pthumb)].thumbnailUrl = await uploadMediaFile(file, 'projects');
      markDirty();
      renderActiveTab();
    });
  });
  list.querySelectorAll('[data-pgal-up]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const idx = Number(e.target.dataset.pgalUp);
      draftData.projects[idx].gallery = draftData.projects[idx].gallery || [];
      draftData.projects[idx].gallery.push(await uploadMediaFile(file, 'gallery'));
      markDirty();
      renderActiveTab();
    });
  });
  list.querySelectorAll('[data-ppdf-up]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const idx = Number(e.target.dataset.ppdfUp);
      const url = await uploadMediaFile(file, 'papers');
      draftData.projects[idx].pdfs = draftData.projects[idx].pdfs || [];
      draftData.projects[idx].pdfs.push({ title: file.name, url });
      markDirty();
      renderActiveTab();
    });
  });
  list.querySelectorAll('[data-ppdf-link]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.ppdfLink);
      draftData.projects[idx].pdfs = draftData.projects[idx].pdfs || [];
      draftData.projects[idx].pdfs.push({ title: 'IEEE Paper / Report', url: 'https://' });
      markDirty();
      renderActiveTab();
    });
  });
  list.querySelectorAll('[data-ppub-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.ppubAdd);
      draftData.projects[idx].publications = draftData.projects[idx].publications || [];
      draftData.projects[idx].publications.push({ title: 'Web Article / Publication', url: 'https://' });
      markDirty();
      renderActiveTab();
    });
  });
  list.querySelectorAll('[data-pdf-pi]').forEach((el) => {
    el.addEventListener('input', (e) => {
      const pi = Number(e.target.dataset.pdfPi);
      const j = Number(e.target.dataset.pdfJ);
      draftData.projects[pi].pdfs[j][e.target.dataset.pdfK] = e.target.value;
      markDirty();
    });
  });
  list.querySelectorAll('[data-pdf-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [pi, j] = btn.dataset.pdfDel.split(':').map(Number);
      draftData.projects[pi].pdfs.splice(j, 1);
      markDirty();
      renderActiveTab();
    });
  });
  list.querySelectorAll('[data-pub-pi]').forEach((el) => {
    el.addEventListener('input', (e) => {
      const pi = Number(e.target.dataset.pubPi);
      const j = Number(e.target.dataset.pubJ);
      draftData.projects[pi].publications[j][e.target.dataset.pubK] = e.target.value;
      markDirty();
    });
  });
  list.querySelectorAll('[data-pub-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [pi, j] = btn.dataset.pubDel.split(':').map(Number);
      draftData.projects[pi].publications.splice(j, 1);
      markDirty();
      renderActiveTab();
    });
  });
  list.querySelectorAll('[data-pdel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftData.projects.splice(Number(btn.dataset.pdel), 1);
      markDirty();
      renderActiveTab();
    });
  });
}

async function renderCertificationsTab(container) {
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center">
      <p class="muted-text">Certificates are grouped by Company / Issuer on your portfolio. Upload the Company Logo, Certificate Image, and Certificate PDF here.</p>
      <button type="button" class="btn btn-primary btn-sm" id="cert-add-btn">+ Add Certification</button>
    </div>
    <div id="cert-items" class="stack-form"></div>
  `;
  container.querySelector('#cert-add-btn').addEventListener('click', () => addNewItemForTab('certifications'));

  const list = container.querySelector('#cert-items');
  const cards = await Promise.all(
    (draftData.certifications || []).map(async (c, i) => {
      const logo = await resolveMediaUrl(c.logoUrl);
      return `
      <div class="cms-card">
        <div class="cms-item-header">
          <strong>${escapeHtml(c.issuer || 'Issuer')} &mdash; ${escapeHtml(c.title || 'Certification')}</strong>
          <button type="button" class="btn btn-danger btn-sm" data-cdel="${i}">Delete</button>
        </div>
        <div class="cms-upload-row">
          ${logo ? `<img class="cms-thumb-preview" src="${escapeHtml(logo)}" alt="Company logo" style="object-fit:contain;background:#fff" />` : ''}
          <label class="btn btn-secondary btn-sm file-btn">Upload Company Logo<input type="file" accept="image/*" data-clogo="${i}" hidden /></label>
          <input type="url" data-ci="${i}" data-ck="logoUrl" value="${escapeHtml(c.logoUrl || '')}" placeholder="Or paste company logo URL" style="max-width:280px" />
        </div>
        <div class="form-row">
          <label><span>Certification Name</span><input data-ci="${i}" data-ck="title" value="${escapeHtml(c.title || '')}" /></label>
          <label><span>Company / Issuer</span><input data-ci="${i}" data-ck="issuer" value="${escapeHtml(c.issuer || '')}" /></label>
        </div>
        <div class="form-row">
          <label><span>Category</span><input data-ci="${i}" data-ck="category" value="${escapeHtml(c.category || '')}" placeholder="Artificial Intelligence" /></label>
          <label><span>Date / Subtitle</span><input data-ci="${i}" data-ck="date" value="${escapeHtml(c.date || '')}" /></label>
        </div>
        <div class="form-row">
          <label><span>Credential ID</span><input data-ci="${i}" data-ck="credentialId" value="${escapeHtml(c.credentialId || '')}" /></label>
          <label><span>Verified Credential URL</span><input data-ci="${i}" data-ck="verifyUrl" value="${escapeHtml(c.verifyUrl || '')}" placeholder="https://..." /></label>
        </div>
        <div class="cms-upload-row">
          <label class="btn btn-secondary btn-sm file-btn">Upload Certificate Image ${c.imageUrl ? '✓' : ''}<input type="file" accept="image/*" data-cimg="${i}" hidden /></label>
          <label class="btn btn-secondary btn-sm file-btn">Upload Certificate PDF ${c.pdfUrl ? '✓' : ''}<input type="file" accept="application/pdf" data-cpdf="${i}" hidden /></label>
        </div>
      </div>`;
    })
  );
  list.innerHTML = cards.join('');

  list.querySelectorAll('[data-ci]').forEach((el) => {
    el.addEventListener('input', (e) => {
      draftData.certifications[Number(e.target.dataset.ci)][e.target.dataset.ck] = e.target.value;
      markDirty();
    });
  });
  list.querySelectorAll('[data-clogo]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const idx = Number(e.target.dataset.clogo);
      const url = await uploadMediaFile(file, 'company-logos');
      const issuer = (draftData.certifications[idx].issuer || '').trim();
      draftData.certifications.forEach((cert) => {
        if ((cert.issuer || '').trim() === issuer) cert.logoUrl = url;
      });
      markDirty();
      renderActiveTab();
      showToast('Company logo uploaded & applied!');
    });
  });
  list.querySelectorAll('[data-cimg]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      draftData.certifications[Number(e.target.dataset.cimg)].imageUrl = await uploadMediaFile(file, 'certs');
      markDirty();
      renderActiveTab();
      showToast('Certificate image uploaded!');
    });
  });
  list.querySelectorAll('[data-cpdf]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      draftData.certifications[Number(e.target.dataset.cpdf)].pdfUrl = await uploadMediaFile(file, 'certs');
      markDirty();
      renderActiveTab();
      showToast('Certificate PDF uploaded!');
    });
  });
  list.querySelectorAll('[data-cdel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftData.certifications.splice(Number(btn.dataset.cdel), 1);
      markDirty();
      renderActiveTab();
    });
  });
}

function renderHackathonsTab(container) {
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center">
      <p class="muted-text">Track Hackathons and Ideathons attended with roles, awards, photos, and submission links.</p>
      <button type="button" class="btn btn-primary btn-sm" id="hack-add-btn">+ Add Event</button>
    </div>
    <div id="hack-items" class="stack-form"></div>
  `;
  container.querySelector('#hack-add-btn').addEventListener('click', () => addNewItemForTab('hackathons'));

  const list = container.querySelector('#hack-items');
  list.innerHTML = (draftData.hackathons || [])
    .map(
      (h, i) => `
    <div class="cms-card">
      <div class="cms-item-header">
        <strong>${escapeHtml(h.eventName || 'Event')}</strong>
        <button type="button" class="btn btn-danger btn-sm" data-hdel="${i}">Delete</button>
      </div>
      <div class="form-row">
        <label><span>Type</span>
          <select data-hi="${i}" data-hk="type">
            <option value="Hackathon" ${h.type === 'Hackathon' ? 'selected' : ''}>Hackathon</option>
            <option value="Ideathon" ${h.type === 'Ideathon' ? 'selected' : ''}>Ideathon</option>
          </select>
        </label>
        <label><span>Date</span><input data-hi="${i}" data-hk="date" value="${escapeHtml(h.date || '')}" /></label>
      </div>
      <div class="form-row">
        <label><span>Event Name</span><input data-hi="${i}" data-hk="eventName" value="${escapeHtml(h.eventName || '')}" /></label>
        <label><span>Award / Outcome</span><input data-hi="${i}" data-hk="award" value="${escapeHtml(h.award || '')}" /></label>
      </div>
      <div class="form-row">
        <label><span>Your Role</span><input data-hi="${i}" data-hk="role" value="${escapeHtml(h.role || '')}" /></label>
        <label><span>Submission / Repo Link</span><input data-hi="${i}" data-hk="projectLink" value="${escapeHtml(h.projectLink || '')}" /></label>
      </div>
      <label><span>Summary</span><textarea data-hi="${i}" data-hk="summary" rows="2">${escapeHtml(h.summary || '')}</textarea></label>
      <div class="cms-upload-row">
        <label class="btn btn-secondary btn-sm file-btn">Upload Event Photo<input type="file" accept="image/*" data-himg="${i}" hidden /></label>
      </div>
    </div>`
    )
    .join('');

  list.querySelectorAll('[data-hi]').forEach((el) => {
    el.addEventListener('input', (e) => {
      draftData.hackathons[Number(e.target.dataset.hi)][e.target.dataset.hk] = e.target.value;
      markDirty();
    });
  });
  list.querySelectorAll('[data-himg]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      draftData.hackathons[Number(e.target.dataset.himg)].imageUrl = await uploadMediaFile(file, 'hackathons');
      markDirty();
      showToast('Event photo uploaded!');
    });
  });
  list.querySelectorAll('[data-hdel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftData.hackathons.splice(Number(btn.dataset.hdel), 1);
      markDirty();
      renderActiveTab();
    });
  });
}

async function renderMentorsTab(container) {
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center">
      <p class="muted-text">Add mentors and inspirations with their photos, titles, and why they inspire you.</p>
      <button type="button" class="btn btn-primary btn-sm" id="mentor-add-btn">+ Add Mentor</button>
    </div>
    <div id="mentor-items" class="stack-form"></div>
  `;
  container.querySelector('#mentor-add-btn').addEventListener('click', () => addNewItemForTab('mentors'));

  const list = container.querySelector('#mentor-items');
  const cards = await Promise.all(
    (draftData.mentors || []).map(async (m, i) => {
      const photo = await resolveMediaUrl(m.photoUrl);
      return `
      <div class="cms-card">
        <div class="cms-item-header">
          <strong>${escapeHtml(m.name || 'Mentor')}</strong>
          <button type="button" class="btn btn-danger btn-sm" data-mdel="${i}">Delete</button>
        </div>
        <div class="cms-upload-row">
          ${photo ? `<img class="cms-thumb-preview" src="${escapeHtml(photo)}" alt="Mentor" />` : ''}
          <label class="btn btn-secondary btn-sm file-btn">Upload Mentor Photo<input type="file" accept="image/*" data-mimg="${i}" hidden /></label>
          <input type="url" data-mi="${i}" data-mk="photoUrl" value="${escapeHtml(m.photoUrl || '')}" placeholder="Or photo URL" style="max-width:300px" />
        </div>
        <div class="form-row">
          <label><span>Name</span><input data-mi="${i}" data-mk="name" value="${escapeHtml(m.name || '')}" /></label>
          <label><span>Role / Title</span><input data-mi="${i}" data-mk="role" value="${escapeHtml(m.role || '')}" /></label>
        </div>
        <label><span>LinkedIn / Profile URL</span><input data-mi="${i}" data-mk="profileUrl" value="${escapeHtml(m.profileUrl || '')}" /></label>
        <label><span>Inspiration Note</span><textarea data-mi="${i}" data-mk="note" rows="2">${escapeHtml(m.note || '')}</textarea></label>
      </div>`;
    })
  );
  list.innerHTML = cards.join('');

  list.querySelectorAll('[data-mi]').forEach((el) => {
    el.addEventListener('input', (e) => {
      draftData.mentors[Number(e.target.dataset.mi)][e.target.dataset.mk] = e.target.value;
      markDirty();
    });
  });
  list.querySelectorAll('[data-mimg]').forEach((el) => {
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      draftData.mentors[Number(e.target.dataset.mimg)].photoUrl = await uploadMediaFile(file, 'mentors');
      markDirty();
      renderActiveTab();
    });
  });
  list.querySelectorAll('[data-mdel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftData.mentors.splice(Number(btn.dataset.mdel), 1);
      markDirty();
      renderActiveTab();
    });
  });
}

function renderThemeTab(container) {
  const t = draftData.theme;
  container.innerHTML = `
    <div class="cms-card">
      <h3>Typography &amp; Visual Theme Controls</h3>
      <p class="muted-text">Changes preview live immediately across the entire site. Click Save &amp; Publish to persist.</p>
      <div class="form-row">
        <label><span>Heading Font</span>
          <select id="t-hfont">
            ${FONT_OPTIONS.map((f) => `<option value="${f}" ${t.headingFont === f ? 'selected' : ''}>${f}</option>`).join('')}
          </select>
        </label>
        <label><span>Body Font</span>
          <select id="t-bfont">
            ${FONT_OPTIONS.map((f) => `<option value="${f}" ${t.bodyFont === f ? 'selected' : ''}>${f}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="form-row">
        <label><span>Color Theme Preset</span>
          <select id="t-preset">
            ${THEME_PRESETS.map((p) => `<option value="${p.id}" ${t.preset === p.id ? 'selected' : ''}>${p.label}</option>`).join('')}
          </select>
        </label>
        <label><span>Card Corner Radius (${t.borderRadius}px)</span>
          <input type="range" id="t-radius" min="6" max="28" value="${Number(t.borderRadius) || 16}" />
        </label>
      </div>
      <div class="form-row">
        <label><span>Primary Accent Color</span>
          <input type="color" id="t-accent" value="${escapeHtml(t.accentColor || '#14b8a6')}" style="height:44px" />
        </label>
        <label><span>Secondary Accent Color</span>
          <input type="color" id="t-accent2" value="${escapeHtml(t.accentColor2 || '#38bdf8')}" style="height:44px" />
        </label>
      </div>
    </div>

    <div class="cms-card">
      <h3>Visitor Login Gate &amp; Custom Text</h3>
      <label><span>When should visitors enter their Name &amp; Email?</span>
        <select id="t-gate">
          <option value="entrance" ${t.visitorGateMode === 'entrance' ? 'selected' : ''}>At Site Entrance (Require Name + Email before browsing)</option>
          <option value="project" ${t.visitorGateMode === 'project' ? 'selected' : ''}>On Project PDFs &amp; Details (Browse freely, sign in to open projects)</option>
          <option value="optional" ${t.visitorGateMode === 'optional' ? 'selected' : ''}>Optional (Visitor Sign-In button only)</option>
        </select>
      </label>
      <div class="form-row">
        <label><span>Visitor Modal Badge</span>
          <input id="t-vbadge" value="${escapeHtml(t.visitorModalBadge || 'Visitor Access')}" />
        </label>
        <label><span>Visitor Modal Heading</span>
          <input id="t-vtitle" value="${escapeHtml(t.visitorModalTitle || 'Welcome to My Portfolio')}" />
        </label>
      </div>
      <label><span>Entrance Login Prompt Text</span>
        <textarea id="t-vintro" rows="2">${escapeHtml(t.visitorModalIntro || 'Enter your name and email to continue to the portfolio.')}</textarea>
      </label>
      <label><span>Project-Gate Login Prompt Text</span>
        <textarea id="t-vproj" rows="2">${escapeHtml(t.visitorModalProjectPrompt || 'Enter your name and email once to explore project photos, PDFs, IEEE papers, and web publications.')}</textarea>
      </label>
    </div>
  `;

  const updateThemeField = (key, val) => {
    t[key] = val;
    applyTheme(t);
    markDirty();
  };
  container.querySelector('#t-hfont').addEventListener('change', (e) => updateThemeField('headingFont', e.target.value));
  container.querySelector('#t-bfont').addEventListener('change', (e) => updateThemeField('bodyFont', e.target.value));
  container.querySelector('#t-preset').addEventListener('change', (e) => updateThemeField('preset', e.target.value));
  container.querySelector('#t-radius').addEventListener('input', (e) => updateThemeField('borderRadius', Number(e.target.value)));
  container.querySelector('#t-accent').addEventListener('input', (e) => updateThemeField('accentColor', e.target.value));
  container.querySelector('#t-accent2').addEventListener('input', (e) => updateThemeField('accentColor2', e.target.value));
  container.querySelector('#t-gate').addEventListener('change', (e) => updateThemeField('visitorGateMode', e.target.value));
  container.querySelector('#t-vbadge').addEventListener('input', (e) => updateThemeField('visitorModalBadge', e.target.value));
  container.querySelector('#t-vtitle').addEventListener('input', (e) => updateThemeField('visitorModalTitle', e.target.value));
  container.querySelector('#t-vintro').addEventListener('input', (e) => updateThemeField('visitorModalIntro', e.target.value));
  container.querySelector('#t-vproj').addEventListener('input', (e) => updateThemeField('visitorModalProjectPrompt', e.target.value));
}

async function renderVisitorsTab(container) {
  container.innerHTML = '<div class="cms-card"><p class="muted-text">Loading visitor logs and contact messages...</p></div>';
  try {
    const [visitors, messages] = await Promise.all([fetchVisitorLogs(), fetchContactMessages()]);
    container.innerHTML = `
      <div class="cms-card">
        <div class="cms-item-header">
          <h3>Signed-In Visitors (${visitors.length})</h3>
          <button type="button" class="btn btn-secondary btn-sm" id="export-visitors-csv">Export CSV</button>
        </div>
        ${
          visitors.length
            ? `<div style="overflow-x:auto"><table class="data-table">
                <thead><tr><th>Name</th><th>Email</th><th>Access Scope</th><th>Visited At</th></tr></thead>
                <tbody>
                  ${visitors
                    .map(
                      (v) => `<tr>
                        <td>${escapeHtml(v.name)}</td>
                        <td>${escapeHtml(v.email)}</td>
                        <td>${escapeHtml(v.access_scope || 'site')}</td>
                        <td>${escapeHtml(new Date(v.visited_at).toLocaleString())}</td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table></div>`
            : '<p class="muted-text">No visitors logged yet.</p>'
        }
      </div>

      <div class="cms-card">
        <h3>Contact Messages (${messages.length})</h3>
        ${
          messages.length
            ? `<div style="overflow-x:auto"><table class="data-table">
                <thead><tr><th>From</th><th>Email</th><th>Subject</th><th>Message</th><th>Date</th></tr></thead>
                <tbody>
                  ${messages
                    .map(
                      (m) => `<tr>
                        <td>${escapeHtml(m.name)}</td>
                        <td>${escapeHtml(m.email)}</td>
                        <td>${escapeHtml(m.subject || '')}</td>
                        <td>${escapeHtml(m.message)}</td>
                        <td>${escapeHtml(new Date(m.created_at).toLocaleString())}</td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table></div>`
            : '<p class="muted-text">No contact messages yet.</p>'
        }
      </div>
    `;

    container.querySelector('#export-visitors-csv')?.addEventListener('click', () => {
      const rows = [['Name', 'Email', 'Scope', 'Visited At'], ...visitors.map((v) => [v.name, v.email, v.access_scope || 'site', v.visited_at])];
      const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'visitor-logs.csv';
      a.click();
      URL.revokeObjectURL(url);
    });
  } catch (err) {
    container.innerHTML = `<div class="cms-card"><p class="form-feedback">${escapeHtml(err.message || 'Could not load logs')}</p></div>`;
  }
}

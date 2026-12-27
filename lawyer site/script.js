const menuToggle = document.querySelector('.menu-toggle');
const siteNav = document.querySelector('.site-nav');

menuToggle.addEventListener('click', () => {
  const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
  menuToggle.setAttribute('aria-expanded', String(!isOpen));
  menuToggle.setAttribute('aria-label', isOpen ? 'Open navigation' : 'Close navigation');
  siteNav.classList.toggle('open', !isOpen);
});

siteNav.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Open navigation');
    siteNav.classList.remove('open');
  });
});

document.querySelector('#year').textContent = new Date().getFullYear();

const siteActivity = JSON.parse(localStorage.getItem('lawyerSiteActivity') || '{"views":[],"whatsapp":0,"inquiries":[]}');
siteActivity.views.push(new Date().toISOString());
siteActivity.sources = siteActivity.sources || { direct: 0, referral: 0 };
if (document.referrer) siteActivity.sources.referral = (siteActivity.sources.referral || 0) + 1;
else siteActivity.sources.direct = (siteActivity.sources.direct || 0) + 1;
localStorage.setItem('lawyerSiteActivity', JSON.stringify(siteActivity));

const savedContent = JSON.parse(localStorage.getItem('lawyerSiteContent') || '{}');
const heroTitle = document.querySelector('.hero h1');
const heroIntro = document.querySelector('.hero-intro');
if (savedContent.heroTitle) heroTitle.innerHTML = savedContent.heroTitle.replace(/\n/g, '<br>');
if (savedContent.heroIntro) heroIntro.textContent = savedContent.heroIntro;
if (savedContent.phone) {
  document.querySelectorAll('a[href^="tel:"], a[href^="https://wa.me/"]').forEach((link) => {
    if (link.classList.contains('contact-phone') || link.closest('.contact-details')) {
      const strong = link.querySelector('strong');
      if (strong) strong.textContent = savedContent.phone;
    }
  });
}

document.querySelectorAll('a[href^="https://wa.me/"]').forEach((link) => {
  link.addEventListener('click', () => {
    const activity = JSON.parse(localStorage.getItem('lawyerSiteActivity') || '{"views":[],"whatsapp":0,"inquiries":[]}');
    activity.whatsapp = (activity.whatsapp || 0) + 1;
    localStorage.setItem('lawyerSiteActivity', JSON.stringify(activity));
  });
});

document.querySelectorAll('a[href^="mailto:"]').forEach((link) => {
  link.addEventListener('click', () => {
    const activity = JSON.parse(localStorage.getItem('lawyerSiteActivity') || '{"views":[],"whatsapp":0,"email":0,"sources":{"direct":0,"referral":0},"inquiries":[]}');
    activity.email = (activity.email || 0) + 1;
    localStorage.setItem('lawyerSiteActivity', JSON.stringify(activity));
  });
});

const publicSupabase = window.supabase?.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

if (publicSupabase) {
  publicSupabase.from('site_events').insert({
    event: 'page_view',
    source: document.referrer ? 'referral' : 'direct'
  }).then(() => {});

  publicSupabase.from('site_content').select('value').eq('id', 'homepage').maybeSingle().then(({ data }) => {
    if (!data?.value) return;
    const published = data.value;
    if (published.heroTitle) document.querySelector('.hero h1').innerHTML = published.heroTitle.replace(/\n/g, '<br>');
    if (published.heroIntro) document.querySelector('.hero-intro').textContent = published.heroIntro;
  });

  document.querySelectorAll('a[href^="https://wa.me/"]').forEach((link) => {
    link.addEventListener('click', () => {
      publicSupabase.from('site_events').insert({ event: 'whatsapp_click', source: 'website' }).then(() => {});
    });
  });

  document.querySelectorAll('a[href^="mailto:"]').forEach((link) => {
    link.addEventListener('click', () => {
      publicSupabase.from('site_events').insert({ event: 'email_click', source: 'website' }).then(() => {});
    });
  });
}

const contactForm = document.querySelector('#contact-form');
const whatsappRequest = document.querySelector('#whatsapp-request');
if (whatsappRequest && contactForm) {
  whatsappRequest.addEventListener('click', () => {
    if (!contactForm.checkValidity()) {
      contactForm.reportValidity();
      return;
    }
    const formData = new FormData(contactForm);
    const message = [
      'Hello, I would like to request a consultation.',
      `Name: ${formData.get('name')}`,
      `Email: ${formData.get('email')}`,
      `Phone: ${formData.get('phone') || 'Not provided'}`,
      `How can I help: ${formData.get('matter')}`
    ].join('\n');
    window.open(`https://wa.me/17078914174?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  });
}

if (contactForm) {
  contactForm.addEventListener('submit', () => {
    if (!publicSupabase) return;
    const formData = new FormData(contactForm);
    publicSupabase.from('site_inquiries').insert({
      name: formData.get('name'),
      email: formData.get('email'),
      phone: formData.get('phone'),
      matter: formData.get('matter')
    }).then(() => {});
  });
}
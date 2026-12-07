import { brand } from './brand';

const offlineCopy = {
  customer: {
    app: 'هومنتال',
    title: 'ارتباط با اینترنت قطع است',
    message: 'برای مشاهده قیمت‌های زنده، پیگیری سفارش و اطلاعات کیف پول هومنتال به اتصال اینترنت نیاز دارید.',
    home: 'بازگشت به صفحه اصلی',
  },
  partners: {
    app: 'هومنتال همکاران',
    title: 'اتصال اینترنت در دسترس نیست',
    message: 'برای دریافت پیشنهادهای اعزام و به‌روزرسانی سفارش‌ها و اطلاعات مالی همکاران، اتصال اینترنت را بررسی کنید.',
    home: 'بازگشت به صفحه اصلی همکاران',
  },
};

// The worker can serve this document at any failed navigation URL, before any app scripts are cached.
export function offlineResponse(portal: keyof typeof offlineCopy): Response {
  const copy = offlineCopy[portal];
  const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="${brand.ink}">
  <title>${copy.title} | ${copy.app}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 1rem;
      padding-top: max(1rem, env(safe-area-inset-top, 0px));
      padding-bottom: max(1rem, env(safe-area-inset-bottom, 0px));
      min-height: 100vh;
      min-height: 100svh;
      display: grid;
      place-items: center;
      background: ${brand.canvas};
      color: ${brand.ink};
      font: 1rem/1.8 Vazirmatn, Tahoma, sans-serif;
    }
    main {
      width: 100%;
      max-width: 26rem;
      padding: 2rem;
      border-radius: 1.5rem;
      text-align: center;
      background: ${brand.white};
      box-shadow: 0 4px 20px rgb(11 31 58 / .1);
    }
    img { border-radius: .75rem; }
    h1 { margin: 1rem 0 .5rem; font-size: 1.25rem; }
    p { margin: 0 0 1.5rem; }
    a { display: block; padding: .65rem; border-radius: .9rem; color: inherit; font-weight: bold; }
    a.retry { background: ${brand.gold}; color: ${brand.ink}; text-decoration: none; }
    a:focus-visible { outline: 3px solid #145EAB; outline-offset: 2px; }
    @media (prefers-color-scheme: dark) {
      body.partners { background: ${brand.field}; color: ${brand.fieldText}; }
      .partners main { background: ${brand.fieldCard}; }
    }
  </style>
</head>
<body class="${portal}">
  <main>
    <img src="/icons/icon-192.png" width="56" height="56" alt="${copy.app}">
    <h1>${copy.title}</h1>
    <p>${copy.message}</p>
    <a class="retry" href="">تلاش مجدد</a>
    <a href="/">${copy.home}</a>
  </main>
</body>
</html>`;
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Language': 'fa' },
  });
}

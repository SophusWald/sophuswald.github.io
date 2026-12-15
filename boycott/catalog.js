// Each service becomes one independently switchable browser ruleset.
// Keep domains disjoint. The browser matches all subdomains automatically.
const companies = [
  {
    id: 'alphabet', name: 'Alphabet', category: 'Technology',
    source: 'https://www.sec.gov/Archives/edgar/data/1652044/000165204426000018/goog-20251231.htm',
    preview: 'Google, YouTube, Gmail, Google Maps',
    services: {
      'Google (Search, Gmail, Google Maps, Drive, Docs)': ['google.com', 'google.dk', 'google.co.uk', 'google.de', 'google.fr', 'gmail.com', 'maps.app.goo.gl'],
      'YouTube': ['youtube.com', 'youtu.be', 'youtube-nocookie.com']
    },
    note: 'Google services share google.com. Leave Google unchecked if you need Google sign-in or access to email, documents or maps.'
  },
  {
    id: 'meta', name: 'Meta', category: 'Technology',
    source: 'https://www.sec.gov/Archives/edgar/data/1326801/000162828026003942/meta-20251231.htm',
    services: {
      'Facebook': ['facebook.com', 'fb.com', 'fb.watch'],
      'Instagram': ['instagram.com'],
      'WhatsApp': ['whatsapp.com', 'wa.me'],
      'Threads': ['threads.com', 'threads.net'],
      'Messenger': ['messenger.com', 'm.me'],
      'Meta': ['meta.com', 'meta.ai']
    }
  },
  {
    id: 'amazon', name: 'Amazon', category: 'Technology',
    source: 'https://www.aboutamazon.com/what-we-do',
    services: {
      'Amazon': ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.fr', 'amazon.se', 'amazon.it', 'amazon.es', 'amazon.ca', 'amzn.to'],
      'Prime Video': ['primevideo.com'],
      'Twitch': ['twitch.tv'],
      'Audible': ['audible.com', 'audible.co.uk', 'audible.de'],
      'Wondery': ['wondery.com']
    },
    note: 'Amazon includes the store, Music, the AWS console at aws.amazon.com and Prime Video pages on Amazon. Sites hosted on AWS do not automatically match.'
  },
  {
    id: 'microsoft', name: 'Microsoft', category: 'Technology',
    source: 'https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm',
    services: {
      'LinkedIn': ['linkedin.com', 'lnkd.in'],
      'Bing': ['bing.com'],
      'MSN': ['msn.com'],
      'Xbox': ['xbox.com'],
      'GitHub': ['github.com'],
      'Microsoft': ['microsoft.com', 'microsoftonline.com', 'office.com', 'live.com', 'outlook.com']
    },
    note: 'Microsoft includes work and school sign-in. GitHub Pages sites on github.io are outside this list.'
  },
  {
    id: 'disney', name: 'The Walt Disney Company', category: 'Entertainment',
    source: 'https://www.sec.gov/Archives/edgar/data/1744489/000174448925000155/dis-20250927.htm',
    services: {
      'Disney+': ['disneyplus.com', 'disney.com'],
      'Hulu': ['hulu.com'],
      'ESPN': ['espn.com'],
      'ABC News': ['abcnews.com', 'abcnews.go.com'],
      'National Geographic': ['nationalgeographic.com']
    }
  },
  {
    id: 'comcast', name: 'Comcast', category: 'Entertainment',
    source: 'https://www.sec.gov/Archives/edgar/data/1166691/000162828026004994/cmcsa-20251231.htm',
    services: {
      'NBC': ['nbc.com', 'nbcnews.com', 'nbcsports.com', 'nbcuniversal.com'],
      'Peacock': ['peacocktv.com'],
      'Sky': ['sky.com', 'skynews.com', 'skysports.com'],
      'Telemundo': ['telemundo.com'],
      'Universal Pictures': ['universalpictures.com']
    }
  },
  {
    id: 'news', name: 'News Corp', category: 'News',
    source: 'https://newscorp.com/wp-content/uploads/2025/10/News-Corp-2025-Annual-Report.pdf#page=135',
    services: {
      'The Wall Street Journal': ['wsj.com'],
      'New York Post': ['nypost.com', 'pagesix.com'],
      'The Times': ['thetimes.com', 'thetimes.co.uk'],
      'The Sun': ['thesun.co.uk', 'the-sun.com']
    }
  },
  {
    id: 'fox', name: 'Fox Corporation', category: 'News',
    source: 'https://www.foxcorporation.com/about-us/',
    services: {
      'Fox News': ['foxnews.com', 'foxbusiness.com'],
      'Fox Sports': ['foxsports.com'],
      'Tubi': ['tubitv.com'],
      'Fox': ['fox.com']
    }
  }
];

for (const company of companies) {
  company.sites = Object.entries(company.services).map(([name, domains]) => ({
    name, domains, id: company.id + '-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  }));
}
const sites = companies.flatMap(company => company.sites);

// Each service is independently selectable in the directory and extension.
// Keep domains disjoint. The browser matches all subdomains automatically.
const companies = [
  {
    id: 'alphabet', name: 'Alphabet', category: 'Technology',
    source: 'https://www.sec.gov/Archives/edgar/data/1652044/000165204426000018/goog-20251231.htm',
    owner: 'Larry Page and Sergey Brin',
    contextSource: 'https://www.sec.gov/Archives/edgar/data/1652044/000130817926000342/goog2025_courtesy-pdf.pdf#page=77',
    preview: 'Google, YouTube, Gmail, Google Maps',
    services: {
      'Google (Search, Gmail, Google Maps, Drive, Docs)': ['google.com', 'google.dk', 'google.co.uk', 'google.de', 'google.fr', 'gmail.com', 'maps.app.goo.gl'],
      'YouTube': ['youtube.com', 'youtu.be', 'youtube-nocookie.com']
    },
    note: 'Page and Brin together hold a majority of the votes at Alphabet. Google services share google.com. Leave Google unchecked if you need Google sign-in or access to email, documents or maps.'
  },
  {
    id: 'meta', name: 'Meta', category: 'Technology',
    owner: 'Mark Zuckerberg',
    note: 'Mark Zuckerberg controls a majority of the votes at Meta.',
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
    note: 'Amazon includes the store, Music, the AWS console at aws.amazon.com and Prime Video pages on Amazon. Sites hosted on AWS do not automatically match. For The Washington Post, see Nash Holdings, the company Jeff Bezos owns separately from Amazon.'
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
  },
  {
    id: 'nash', name: 'Nash Holdings', category: 'News',
    owner: 'Jeff Bezos',
    source: 'https://www.washingtonpost.com/business/economy/washington-post-closes-sale-to-amazon-founder-jeff-bezos/2013/10/01/fca3b16a-2acf-11e3-97a3-ff2758228523_story.html',
    services: {
      'The Washington Post': ['washingtonpost.com', 'wapo.st']
    },
    note: 'Jeff Bezos bought The Washington Post through his private company Nash Holdings. Selecting Amazon leaves the newspaper accessible.'
  },
  {
    id: 'blueorigin', name: 'Blue Origin', category: 'Technology',
    owner: 'Jeff Bezos',
    source: 'https://www.forbes.com/profile/jeff-bezos/',
    contextSource: 'https://www.blueorigin.com/news/blue-origin-raises-more-than-10-billion-in-series-a',
    note: 'Forbes estimates that Jeff Bezos holds a majority stake in Blue Origin.',
    services: { 'Blue Origin': ['blueorigin.com'] }
  },
  {
    id: 'apple', name: 'Apple', category: 'Technology',
    source: 'https://www.apple.com/services/',
    services: {
      'Apple Music, TV, Podcasts and News': ['apple.com'],
      'iCloud': ['icloud.com']
    },
    note: 'Apple’s media services share apple.com with the store, support and Apple Account sign-in.'
  },
  {
    id: 'bytedance', name: 'ByteDance', category: 'Technology',
    source: 'https://www.bytedance.com/products-services',
    services: {
      'TikTok': ['tiktok.com'],
      'CapCut': ['capcut.com'],
      'Lemon8': ['lemon8-app.com'],
      'Douyin': ['douyin.com']
    },
    note: 'These domains apply worldwide. A separate joint venture handles US operations for TikTok, CapCut and Lemon8. ByteDance holds a minority stake in that venture.',
    contextSource: 'https://newsroom.tiktok.com/announcement-from-the-new-tiktok-usds-joint-venture-llc?lang=en'
  },
  {
    id: 'spotify', name: 'Spotify', category: 'Entertainment',
    source: 'https://newsroom.spotify.com/2025-03-13/bill-simmons-reflects-on-five-years-of-the-ringer/',
    services: {
      'Spotify Music and Podcasts': ['spotify.com', 'spotify.link', 'spoti.fi'],
      'The Ringer': ['theringer.com']
    }
  },
  {
    id: 'skydance', name: 'Skydance', category: 'Entertainment',
    source: 'https://www.sec.gov/Archives/edgar/data/2041610/000110465926113913/tm2626659d7_ex99-1.htm',
    services: {
      'Paramount+': ['paramountplus.com'],
      'HBO Max': ['hbomax.com', 'max.com', 'hbo.com'],
      'CNN': ['cnn.com'],
      'CBS News': ['cbsnews.com'],
      'CBS': ['cbs.com', 'cbssports.com'],
      'Warner Bros.': ['warnerbros.com'],
      'Pluto TV': ['pluto.tv'],
      'MTV': ['mtv.com']
    }
  },
  {
    id: 'sony', name: 'Sony Group', category: 'Entertainment',
    source: 'https://www.sonypictures.com/corp/press_releases/2026/1008',
    services: {
      'PlayStation': ['playstation.com'],
      'Crunchyroll': ['crunchyroll.com'],
      'Sony Pictures': ['sonypictures.com'],
      'Sony Music': ['sonymusic.com']
    }
  },
  {
    id: 'netflix', name: 'Netflix', category: 'Entertainment',
    source: 'https://about.netflix.com/en/news/whats-next-for-netflix-games',
    services: {
      'Netflix streaming and games': ['netflix.com']
    }
  },
  {
    id: 'bertelsmann', name: 'Bertelsmann', category: 'Entertainment',
    source: 'https://www.bertelsmann.com/en/divisions/',
    services: {
      'RTL Group': ['rtl.com', 'rtl.de', 'rtlplus.com'],
      'Penguin Random House': ['penguinrandomhouse.com'],
      'BMG': ['bmg.com']
    }
  },
  {
    id: 'springer', name: 'Axel Springer', category: 'News',
    source: 'https://www.axelspringer.com/en/brands',
    services: {
      'Politico': ['politico.com', 'politico.eu'],
      'Business Insider': ['businessinsider.com'],
      'Bild': ['bild.de'],
      'Welt': ['welt.de']
    }
  },
  {
    id: 'advance', name: 'Advance (Condé Nast)', category: 'News',
    source: 'https://www.advance.com/about',
    contextSource: 'https://www.condenast.com/',
    services: {
      'Wired': ['wired.com'],
      'The New Yorker': ['newyorker.com'],
      'Vogue': ['vogue.com'],
      'Vanity Fair': ['vanityfair.com'],
      'GQ': ['gq.com']
    }
  },
  {
    id: 'hearst', name: 'Hearst', category: 'News',
    source: 'https://careers.hearst.com/magazines',
    services: {
      'Cosmopolitan': ['cosmopolitan.com'],
      'Esquire': ['esquire.com'],
      'Harper’s Bazaar': ['harpersbazaar.com'],
      'Good Housekeeping': ['goodhousekeeping.com'],
      'Men’s Health': ['menshealth.com']
    }
  },
  {
    id: 'penske', name: 'Penske Media', category: 'News',
    source: 'https://www.pmc.com/news',
    services: {
      'The Verge': ['theverge.com'],
      'Rolling Stone': ['rollingstone.com'],
      'Variety': ['variety.com'],
      'Billboard': ['billboard.com'],
      'The Hollywood Reporter': ['hollywoodreporter.com'],
      'Deadline': ['deadline.com'],
      'Eater': ['eater.com'],
      'SB Nation': ['sbnation.com']
    }
  },
  {
    id: 'spacex', name: 'SpaceX', category: 'Technology',
    owner: 'Elon Musk',
    source: 'https://www.investing.com/news/stock-market-news/musk-discloses-484-stake-in-spacex-in-regulatory-filing-4859526',
    contextSource: 'https://www.sec.gov/Archives/edgar/data/1181412/000162828026066880/spcx-20260930.htm',
    services: {
      'X (Twitter)': ['x.com', 'twitter.com', 't.co'],
      'Grok and xAI': ['grok.com', 'x.ai'],
      'Starlink': ['starlink.com'],
      'SpaceX': ['spacex.com'],
      'Cursor': ['cursor.com']
    },
    note: 'Elon Musk controls a majority of the votes at SpaceX. Blocking X also blocks links shortened with t.co.'
  },
  {
    id: 'time', name: 'TIME', category: 'News',
    owner: 'Marc Benioff and Lynne Benioff',
    source: 'https://time.com/5397712/marc-lynne-benioff-time-owners/',
    services: { 'TIME magazine': ['time.com'] }
  },
  {
    id: 'latimes', name: 'Los Angeles Times', category: 'News',
    owner: 'Patrick Soon-Shiong',
    source: 'https://www.latimes.com/sports/lakers/story/2026-08-20/where-lakers-minority-shareholders-stand-on-sale-of-team',
    services: { 'Los Angeles Times': ['latimes.com'] }
  },
  {
    id: 'bloomberg', name: 'Bloomberg L.P.', category: 'News',
    owner: 'Michael Bloomberg',
    source: 'https://www.semafor.com/article/07/28/2026/bloombergs-post-mike-moves-are-in-motion',
    services: { 'Bloomberg News and Businessweek': ['bloomberg.com'] }
  },
  {
    id: 'atlantic', name: 'The Atlantic', category: 'News',
    owner: 'Laurene Powell Jobs',
    source: 'https://cdn.theatlantic.com/media/magazine/pdfs/202407.pdf#page=69',
    services: { 'The Atlantic magazine': ['theatlantic.com'] }
  }
];

for (const company of companies) {
  company.sites = Object.entries(company.services).map(([name, domains]) => ({
    name, domains, id: company.id + '-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  }));
}
const sites = companies.flatMap(company => company.sites);

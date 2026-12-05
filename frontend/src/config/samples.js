// Finished example comics, saved in public/samples so the home page can show
// and open them without calling the AI. Generated with ExplainIT itself.
// Paths are relative to the site; ComicReader needs absolute URLs, see withAbsoluteUrls.

export const SAMPLE_COMICS = [
  {
    "slug": "mrna-vaccines",
    "topic": "How mRNA Vaccines Work",
    "grounded": true,
    "source_citation": {
      "title": "Wikipedia: COVID-19 vaccine",
      "url": "https://en.wikipedia.org/wiki/COVID-19_vaccine",
      "source_type": "wikipedia",
      "citation_label": "Wikipedia — COVID-19 vaccine"
    },
    "panels": [
      {
        "panel_number": 1,
        "title": "Stopping a Virus",
        "caption": "COVID-19 vaccines help our bodies build protection against the virus that causes COVID-19.",
        "image_url": "/samples/mrna-vaccines/panel_1.svg",
        "static_image_url": "/samples/mrna-vaccines/panel_1.png"
      },
      {
        "panel_number": 2,
        "title": "Teaching the Body",
        "caption": "Vaccines like the Pfizer-BioNTech and Moderna ones use mRNA to show our cells how to fight.",
        "image_url": "/samples/mrna-vaccines/panel_2.svg",
        "static_image_url": "/samples/mrna-vaccines/panel_2.png"
      },
      {
        "panel_number": 3,
        "title": "Staying Protected",
        "caption": "Over 13 billion doses have been given worldwide, keeping people safe and healthy.",
        "image_url": "/samples/mrna-vaccines/panel_3.svg",
        "static_image_url": "/samples/mrna-vaccines/panel_3.png"
      }
    ]
  },
  {
    "slug": "black-holes",
    "topic": "Black Hole Event Horizons",
    "grounded": true,
    "source_citation": {
      "title": "Wikipedia: Event horizon",
      "url": "https://en.wikipedia.org/wiki/Event_horizon",
      "source_type": "wikipedia",
      "citation_label": "Wikipedia — Event horizon"
    },
    "panels": [
      {
        "panel_number": 1,
        "title": "The Invisible Boundary",
        "caption": "An event horizon is a special boundary in spacetime, which is like the grand map of space and time.",
        "image_url": "/samples/black-holes/panel_1.svg",
        "static_image_url": "/samples/black-holes/panel_1.png"
      },
      {
        "panel_number": 2,
        "title": "Slowing Down",
        "caption": "If you watch an object get close to this boundary, it looks like it slows down and turns very red.",
        "image_url": "/samples/black-holes/panel_2.svg",
        "static_image_url": "/samples/black-holes/panel_2.png"
      },
      {
        "panel_number": 3,
        "title": "No Signals Out",
        "caption": "Beyond this boundary, no signals or messages can ever reach an outside observer.",
        "image_url": "/samples/black-holes/panel_3.svg",
        "static_image_url": "/samples/black-holes/panel_3.png"
      }
    ]
  },
  {
    "slug": "photosynthesis",
    "topic": "Photosynthesis",
    "grounded": true,
    "source_citation": {
      "title": "Wikipedia: Photosynthesis",
      "url": "https://en.wikipedia.org/wiki/Photosynthesis",
      "source_type": "wikipedia",
      "citation_label": "Wikipedia — Photosynthesis"
    },
    "panels": [
      {
        "panel_number": 1,
        "title": "Catching the Light",
        "caption": "Plants like me use sunlight to make our own food and fuel our bodies.",
        "image_url": "/samples/photosynthesis/panel_1.svg",
        "static_image_url": "/samples/photosynthesis/panel_1.png"
      },
      {
        "panel_number": 2,
        "title": "Mixing Water and Air",
        "caption": "Inside my cells, I use that light energy to split water and mix it with carbon dioxide from the air.",
        "image_url": "/samples/photosynthesis/panel_2.svg",
        "static_image_url": "/samples/photosynthesis/panel_2.png"
      },
      {
        "panel_number": 3,
        "title": "Sweet Energy and Oxygen",
        "caption": "This turns the sun's energy into sweet sugars for me to eat, while letting fresh oxygen out into the air for everyone.",
        "image_url": "/samples/photosynthesis/panel_3.svg",
        "static_image_url": "/samples/photosynthesis/panel_3.png"
      }
    ]
  },
  {
    "slug": "internet",
    "topic": "How the Internet Works",
    "grounded": true,
    "source_citation": {
      "title": "Wikipedia: Internet",
      "url": "https://en.wikipedia.org/wiki/Internet",
      "source_type": "wikipedia",
      "citation_label": "Wikipedia — Internet"
    },
    "panels": [
      {
        "panel_number": 1,
        "title": "A Net of Nets",
        "caption": "The internet is a giant global system of connected computer networks. It links private, public, and school computers together.",
        "image_url": "/samples/internet/panel_1.svg",
        "static_image_url": "/samples/internet/panel_1.png"
      },
      {
        "panel_number": 2,
        "title": "Talking Together",
        "caption": "It uses a shared rulebook called TCP/IP to let different devices and networks talk to each other across the globe.",
        "image_url": "/samples/internet/panel_2.svg",
        "static_image_url": "/samples/internet/panel_2.png"
      },
      {
        "panel_number": 3,
        "title": "So Many Uses",
        "caption": "It carries web pages, email, streaming media, and online shopping, changing how the whole world shares information.",
        "image_url": "/samples/internet/panel_3.svg",
        "static_image_url": "/samples/internet/panel_3.png"
      }
    ]
  }
];

export function withAbsoluteUrls(sample) {
  const abs = (path) => (path ? new URL(path, window.location.origin).href : path);
  return {
    ...sample,
    panels: sample.panels.map((p) => ({ ...p, image_url: abs(p.image_url), static_image_url: abs(p.static_image_url) })),
  };
}

/* Samudra by TRILOK Group: project content.
 * Edit this file to change residences, areas, contact details or the RERA number.
 * Plans use an 800 × 560 grid; the sea (and the deck) is along the bottom edge. */
window.SAMUDRA = {
  contact: {
    whatsapp: '910000000000',        // country code + number, digits only (placeholder)
    phone: '+910000000000',          // sales gallery (placeholder)
    rera: 'P519000XXXXX',            // MahaRERA registration (placeholder)
  },

  plans: {
    '3bhk': [
      ['Living & Dining', 40, 290, 400, 190], ['Master Bedroom', 440, 290, 320, 190],
      ['Kitchen', 40, 140, 180, 150], ['Bedroom 2', 220, 140, 220, 150], ['Bath', 440, 190, 120, 100],
      ['Bedroom 3', 560, 140, 200, 150], ['Utility', 40, 60, 180, 80], ['Foyer', 220, 60, 220, 80],
      ['Bath', 440, 60, 120, 130], ['Walk-in', 560, 60, 200, 80],
      ['Sun Deck', 40, 480, 720, 50, 'deck'],
    ],
    '4bhk': [
      ['Living', 40, 290, 300, 190], ['Dining', 340, 290, 160, 190], ['Master Suite', 500, 290, 260, 190],
      ['Kitchen', 40, 140, 170, 150], ['Bedroom 2', 210, 140, 170, 150], ['Bedroom 3', 380, 140, 180, 150],
      ['Bedroom 4', 560, 140, 200, 150], ['Utility', 40, 60, 170, 80], ['Foyer', 210, 60, 170, 80],
      ['Bath', 380, 60, 90, 80], ['Bath', 470, 60, 90, 80], ['Dressing', 560, 60, 200, 80],
      ['Sun Deck', 40, 480, 720, 50, 'deck'],
    ],
    'duplex': [
      ['Double-height Living', 40, 270, 420, 210, 'hero'], ['Dining', 460, 270, 300, 210],
      ['Kitchen', 40, 140, 200, 130], ['Guest Bedroom', 240, 140, 220, 130], ['Stair', 460, 140, 120, 130, 'core'],
      ['Powder', 580, 140, 180, 130], ['Staff', 40, 60, 200, 80], ['Foyer', 240, 60, 340, 80], ['Lift', 580, 60, 180, 80, 'core'],
      ['Sun Deck', 40, 480, 720, 50, 'deck'],
    ],
    'penthouse': [
      ['Grand Living', 40, 250, 340, 180, 'hero'], ['Dining', 380, 250, 180, 180], ['Master Suite', 560, 250, 200, 180],
      ['Kitchen', 40, 140, 170, 110], ['Library', 210, 140, 170, 110], ['Stair', 380, 140, 100, 110, 'core'],
      ['Bedroom 2', 480, 140, 140, 110], ['Bedroom 3', 620, 140, 140, 110], ['Staff', 40, 60, 170, 80],
      ['Foyer', 210, 60, 270, 80], ['Lift', 480, 60, 100, 80, 'core'], ['Dressing', 580, 60, 180, 80],
      ['Private Pool', 200, 430, 360, 60, 'pool'], ['Sky Deck', 40, 430, 160, 100, 'deck'], ['Sky Deck', 560, 430, 200, 100, 'deck'],
      ['Sky Deck', 200, 490, 360, 40, 'deck'],
    ],
  },

  levels: [
    {
      id: 'sea', name: 'Levels 06 – 24', title: 'Sea Residences',
      desc: 'Two homes per floor, each with its own lift lobby.',
      units: [
        { id: 'A', type: '3bhk', name: '3 BHK Sea Residence', carpet: 1420, deck: 210, bath: 3, facing: 'West · Sea', parking: 2 },
        { id: 'B', type: '3bhk', name: '3 BHK Sea Residence', carpet: 1385, deck: 195, bath: 3, facing: 'South-west · Sea & Sea Link', parking: 2 },
      ],
    },
    {
      id: 'sky', name: 'Levels 25 – 44', title: 'Sky Residences',
      desc: 'Larger plans above the skyline, with a private foyer.',
      units: [
        { id: 'A', type: '4bhk', name: '4 BHK Sky Residence', carpet: 1980, deck: 260, bath: 4, facing: 'West · Sea', parking: 3 },
        { id: 'B', type: '4bhk', name: '4 BHK Sky Residence', carpet: 2050, deck: 275, bath: 4, facing: 'South-west · Sea & Sea Link', parking: 3 },
      ],
    },
    {
      id: 'duplex', name: 'Levels 45 – 48', title: 'Sky Duplexes',
      desc: 'Four duplex homes with double-height living rooms.',
      units: [
        { id: 'A', type: 'duplex', name: '4 BHK Sky Duplex', carpet: 3240, deck: 420, bath: 5, facing: 'West · Sea', parking: 4 },
        { id: 'B', type: 'duplex', name: '4 BHK Sky Duplex', carpet: 3310, deck: 440, bath: 5, facing: 'South-west · Sea & Sea Link', parking: 4 },
      ],
    },
    {
      id: 'ph', name: 'Levels 49 – 50', title: 'Sky Penthouses',
      desc: 'Two penthouses, each with a private pool on the deck.',
      units: [
        { id: 'P1', type: 'penthouse', name: 'Sky Penthouse North', carpet: 5420, deck: 1100, bath: 5, facing: 'North-west · Sea Link & City', parking: 4 },
        { id: 'P2', type: 'penthouse', name: 'Sky Penthouse South', carpet: 5480, deck: 1150, bath: 5, facing: 'South-west · Open Sea', parking: 4 },
      ],
    },
  ],
};

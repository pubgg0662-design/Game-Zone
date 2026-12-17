/* GAMEZONE local country dataset for Flag Master.
   Each entry: ISO code, display name, accepted aliases, difficulty category and
   the local SVG flag asset path. No remote flag service is used. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});

  function entry(code, name, difficulty, aliases) {
    return {
      code: code,
      name: name,
      aliases: aliases || [],
      difficulty: difficulty,
      flag: 'assets/flags/' + code + '.svg'
    };
  }

  GZ.countries = [
    /* Familiar */
    entry('JP', 'Japan', 'familiar', ['Nippon']),
    entry('FR', 'France', 'familiar', []),
    entry('IT', 'Italy', 'familiar', []),
    entry('DE', 'Germany', 'familiar', ['Deutschland']),
    entry('PL', 'Poland', 'familiar', []),
    entry('NL', 'Netherlands', 'familiar', ['Holland']),
    entry('DK', 'Denmark', 'familiar', []),
    entry('NG', 'Nigeria', 'familiar', []),
    entry('IN', 'India', 'familiar', []),
    entry('US', 'United States', 'familiar', ['USA', 'United States of America', 'America']),
    entry('GB', 'United Kingdom', 'familiar', ['UK', 'Britain', 'Great Britain']),
    entry('CA', 'Canada', 'familiar', []),
    /* Moderate */
    entry('IE', 'Ireland', 'moderate', []),
    entry('AT', 'Austria', 'moderate', []),
    entry('BE', 'Belgium', 'moderate', []),
    entry('SE', 'Sweden', 'moderate', []),
    entry('FI', 'Finland', 'moderate', []),
    entry('BD', 'Bangladesh', 'moderate', []),
    entry('BR', 'Brazil', 'moderate', ['Brasil']),
    entry('CH', 'Switzerland', 'moderate', []),
    entry('KR', 'South Korea', 'moderate', ['Korea', 'Republic of Korea']),
    entry('PT', 'Portugal', 'moderate', []),
    /* Challenging */
    entry('NO', 'Norway', 'challenging', []),
    entry('TR', 'Türkiye', 'challenging', ['Turkey', 'Turkiye']),
    entry('GR', 'Greece', 'challenging', []),
    entry('CZ', 'Czechia', 'challenging', ['Czech Republic']),
    entry('AR', 'Argentina', 'challenging', []),
    entry('KE', 'Kenya', 'challenging', []),
    entry('MY', 'Malaysia', 'challenging', []),
    entry('PH', 'Philippines', 'challenging', []),
    entry('NP', 'Nepal', 'challenging', []),
    entry('QA', 'Qatar', 'challenging', [])
  ];

  GZ.countryByCode = {};
  GZ.countries.forEach(function (country) {
    GZ.countryByCode[country.code] = country;
  });
})(typeof window !== 'undefined' ? window : globalThis);

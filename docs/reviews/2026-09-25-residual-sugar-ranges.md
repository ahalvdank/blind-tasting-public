# M1 residual sugar fixture ranges

Values are integer tenths of grams per litre in `src/data/wines/*.json`. They are **representative simulation ranges**, not universal limits for a wine style or appellation. The legs model can use them as an independent input, but the four ranges and resulting leg timing still need Andrew's spot-check and physical device tuning.

| Profile | Fixture range | Source examples and bounds |
| --- | ---: | --- |
| Sancerre | 0.2–2.5 g/L | [Jean-Marie Reverdy Sancerre](https://www.corkingwines.co.uk/white-wines/european-white-wine/jean-marie-reverdy-cuvee-silex-sancerre-2023.html) lists 0.3 g/L; [Franck Millet Sancerre White](https://www.millet-sancerre.com/en/our-wines/sancerre-white/) lists <2.5 g/L. The 0.2 lower bound is a modest extension below the first example. |
| Rioja Gran Reserva | 0.5–3.0 g/L | [CVNE Imperial Gran Reserva](https://www.hatchmansfield.com/our-winemakers/c-v-n-e/wine/imperial-gran-reserva-2017-6x75cl/) lists <1 g/L; [Marqués de Legarda Gran Reserva](https://www.diprimsa.es/anada-producto/m-legarda-gran-reserva/) lists 2.7 g/L. |
| Champagne Brut NV | 6–10 g/L | [Ayala Brut Majeur](https://www.champagne-ayala.fr/wp-content/uploads/2021/05/champagne-ayala-brut-majeur-fiche-technique-fr.pdf) lists 7 g/L; [Comité Champagne](https://www.champagne.fr/en/champagne-frequently-asked-questions) defines Brut as <12 g/L. |
| 10-year Tawny Port | 95–110 g/L | [Quevedo](https://quevedo.pt/en/product/10-year-old-tawny-port-magnum/?action=generatepdf) lists 95 g/L; [Taylor Fladgate](https://www.kobrandwineandspirits.com/product/taylor_fladgate_10_year_old_tawny_porto/) lists 105.23 g/L; [Pedra Alta](https://buyerscellarswine.ca/tech_sheets/no-10-tawny-port-nv/) lists 107 g/L. |

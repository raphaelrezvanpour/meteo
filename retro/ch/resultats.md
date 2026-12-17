# Vérification des modèles fins — 2026-12-17T20:55Z
Rétrospectif 2026-10-31 -> 2026-12-14, 120 stations ; source : fichiers ouverts Open-Meteo sur AWS (CC BY 4.0), previous_day1 / day2 ; mesures data.gouv.fr. Échéance fixe d'environ 24 h (J+1) ou 48 h (J+2), voir l'en-tête de retro_openmeteo.py.

## J+1 (≈ 24 h avant) | toutes | AROME + ARPEGE + ICON-EU + ICON-D2 + ICON-CH1 + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 3500 | 0.82 | -0.24 | 3500 | 1.22 | -0.05 | 3490 | 1.82 | 89.8 | 0.651 | 27967 | 87.1 | 0.472 |
| ARPEGE | 3500 | 1.15 | -0.79 | 3500 | 1.28 | 0.05 | 3490 | 2.12 | 87.7 | 0.598 | 27967 | 85.9 | 0.459 |
| ICON-EU | 3500 | 0.99 | -0.54 | 3500 | 1.27 | 0.49 | 3490 | 2.21 | 87.4 | 0.594 | 27967 | 85.2 | 0.439 |
| ICON-D2 | 3500 | 0.81 | -0.3 | 3500 | 1.17 | 0.47 | 3490 | 2.15 | 86.9 | 0.576 | 27967 | 86.3 | 0.442 |
| ICON-CH1 | 3500 | 0.91 | -0.25 | 3500 | 1.16 | 0.31 | 3490 | 2.16 | 86.6 | 0.563 | 27967 | 86.6 | 0.439 |
| ICON-CH2 | 3500 | 0.83 | -0.24 | 3500 | 1.2 | 0.37 | 3490 | 2.36 | 83.8 | 0.488 | 27967 | 85.6 | 0.394 |

## J+1 (≈ 24 h avant) | toutes | AROME + ARPEGE + ICON-EU + ICON-D2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 3613 | 0.82 | -0.25 | 3613 | 1.22 | -0.05 | 3603 | 1.79 | 89.4 | 0.638 | 28871 | 87.2 | 0.472 |
| ARPEGE | 3613 | 1.16 | -0.8 | 3613 | 1.28 | 0.05 | 3603 | 2.09 | 87.2 | 0.587 | 28871 | 86.1 | 0.459 |
| ICON-EU | 3613 | 1.0 | -0.56 | 3613 | 1.27 | 0.48 | 3603 | 2.17 | 87.0 | 0.582 | 28871 | 85.3 | 0.439 |
| ICON-D2 | 3613 | 0.82 | -0.32 | 3613 | 1.16 | 0.46 | 3603 | 2.12 | 86.5 | 0.563 | 28871 | 86.4 | 0.443 |

## J+1 (≈ 24 h avant) | toutes | AROME + ARPEGE + ICON-EU + ICON-CH1
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 3837 | 0.82 | -0.26 | 3837 | 1.22 | -0.01 | 3825 | 1.77 | 89.5 | 0.64 | 30651 | 87.4 | 0.468 |
| ARPEGE | 3837 | 1.22 | -0.88 | 3837 | 1.32 | 0.02 | 3825 | 2.05 | 87.5 | 0.591 | 30651 | 86.2 | 0.454 |
| ICON-EU | 3837 | 1.04 | -0.6 | 3837 | 1.31 | 0.47 | 3825 | 2.1 | 87.6 | 0.593 | 30651 | 85.5 | 0.435 |
| ICON-CH1 | 3837 | 0.9 | -0.26 | 3837 | 1.16 | 0.33 | 3825 | 2.11 | 86.7 | 0.56 | 30651 | 86.9 | 0.435 |

## J+1 (≈ 24 h avant) | toutes | AROME + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 3957 | 0.82 | -0.27 | 3957 | 1.23 | -0.01 | 3945 | 1.75 | 89.2 | 0.628 | 31611 | 87.5 | 0.467 |
| ARPEGE | 3957 | 1.22 | -0.89 | 3957 | 1.32 | 0.02 | 3945 | 2.02 | 87.1 | 0.58 | 31611 | 86.4 | 0.455 |
| ICON-EU | 3957 | 1.05 | -0.61 | 3957 | 1.31 | 0.47 | 3945 | 2.07 | 87.1 | 0.581 | 31611 | 85.7 | 0.435 |
| ICON-CH2 | 3957 | 0.83 | -0.26 | 3957 | 1.2 | 0.37 | 3945 | 2.23 | 83.5 | 0.473 | 31611 | 86.2 | 0.393 |

## J+1 (≈ 24 h avant) | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | AROME + ARPEGE + ICON-EU + ICON-D2 + ICON-CH1 + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 496 | 0.94 | -0.22 | 496 | 1.33 | -0.12 | 495 | 2.28 | 88.5 | 0.619 | 3965 | 88.4 | 0.511 |
| ARPEGE | 496 | 1.62 | -0.79 | 496 | 1.42 | -0.1 | 495 | 2.67 | 85.1 | 0.542 | 3965 | 85.4 | 0.468 |
| ICON-EU | 496 | 1.47 | -0.86 | 496 | 1.64 | 0.32 | 495 | 2.65 | 86.3 | 0.573 | 3965 | 85.7 | 0.479 |
| ICON-D2 | 496 | 1.36 | -0.48 | 496 | 1.45 | 0.41 | 495 | 2.47 | 85.3 | 0.544 | 3965 | 87.3 | 0.494 |
| ICON-CH1 | 496 | 1.42 | -0.53 | 496 | 1.3 | -0.01 | 495 | 2.58 | 87.7 | 0.598 | 3965 | 88.1 | 0.507 |
| ICON-CH2 | 496 | 1.33 | -0.34 | 496 | 1.48 | 0.19 | 495 | 2.79 | 85.9 | 0.551 | 3965 | 87.5 | 0.489 |

## J+1 (≈ 24 h avant) | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | AROME + ARPEGE + ICON-EU + ICON-D2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 512 | 0.96 | -0.24 | 512 | 1.34 | -0.11 | 511 | 2.23 | 88.6 | 0.622 | 4093 | 88.5 | 0.509 |
| ARPEGE | 512 | 1.62 | -0.82 | 512 | 1.43 | -0.08 | 511 | 2.65 | 84.3 | 0.526 | 4093 | 85.6 | 0.472 |
| ICON-EU | 512 | 1.49 | -0.9 | 512 | 1.65 | 0.33 | 511 | 2.58 | 86.3 | 0.574 | 4093 | 85.9 | 0.481 |
| ICON-D2 | 512 | 1.37 | -0.51 | 512 | 1.45 | 0.41 | 511 | 2.42 | 85.1 | 0.54 | 4093 | 87.5 | 0.498 |

## J+1 (≈ 24 h avant) | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | AROME + ARPEGE + ICON-EU + ICON-CH1
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 512 | 0.96 | -0.26 | 512 | 1.35 | -0.06 | 511 | 2.21 | 88.8 | 0.626 | 4093 | 88.7 | 0.512 |
| ARPEGE | 512 | 1.63 | -0.82 | 512 | 1.45 | -0.06 | 511 | 2.59 | 85.5 | 0.551 | 4093 | 85.8 | 0.471 |
| ICON-EU | 512 | 1.51 | -0.86 | 512 | 1.69 | 0.38 | 511 | 2.57 | 86.7 | 0.582 | 4093 | 86.1 | 0.481 |
| ICON-CH1 | 512 | 1.43 | -0.53 | 512 | 1.31 | 0.03 | 511 | 2.5 | 88.1 | 0.606 | 4093 | 88.3 | 0.508 |

## J+1 (≈ 24 h avant) | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | AROME + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 528 | 0.97 | -0.27 | 528 | 1.37 | -0.06 | 527 | 2.16 | 89.0 | 0.628 | 4221 | 88.7 | 0.509 |
| ARPEGE | 528 | 1.64 | -0.84 | 528 | 1.46 | -0.05 | 527 | 2.57 | 84.8 | 0.535 | 4221 | 86.0 | 0.474 |
| ICON-EU | 528 | 1.53 | -0.9 | 528 | 1.7 | 0.39 | 527 | 2.5 | 86.7 | 0.583 | 4221 | 86.3 | 0.483 |
| ICON-CH2 | 528 | 1.35 | -0.35 | 528 | 1.49 | 0.23 | 527 | 2.65 | 86.5 | 0.563 | 4221 | 87.8 | 0.487 |

## J+1 (≈ 24 h avant) | montagne (>= 800 m) | AROME + ARPEGE + ICON-EU + ICON-D2 + ICON-CH1 + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 682 | 0.91 | -0.37 | 682 | 1.19 | 0.21 | 682 | 2.37 | 90.2 | 0.67 | 5456 | 88.4 | 0.556 |
| ARPEGE | 682 | 1.09 | -0.45 | 682 | 1.18 | 0.26 | 682 | 3.18 | 85.8 | 0.558 | 5456 | 86.0 | 0.503 |
| ICON-EU | 682 | 1.02 | -0.46 | 682 | 1.46 | 1.01 | 682 | 3.42 | 85.3 | 0.548 | 5456 | 85.8 | 0.491 |
| ICON-D2 | 682 | 0.92 | -0.33 | 682 | 1.27 | 0.89 | 682 | 2.75 | 87.0 | 0.585 | 5456 | 87.2 | 0.518 |
| ICON-CH1 | 682 | 0.95 | -0.36 | 682 | 1.16 | 0.64 | 682 | 3.12 | 88.4 | 0.621 | 5456 | 87.8 | 0.533 |
| ICON-CH2 | 682 | 0.91 | -0.22 | 682 | 1.27 | 0.78 | 682 | 3.2 | 85.5 | 0.545 | 5456 | 86.9 | 0.496 |

## J+1 (≈ 24 h avant) | montagne (>= 800 m) | AROME + ARPEGE + ICON-EU + ICON-D2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 704 | 0.92 | -0.36 | 704 | 1.19 | 0.22 | 704 | 2.37 | 89.9 | 0.662 | 5632 | 88.3 | 0.552 |
| ARPEGE | 704 | 1.09 | -0.47 | 704 | 1.18 | 0.26 | 704 | 3.16 | 85.4 | 0.548 | 5632 | 86.1 | 0.504 |
| ICON-EU | 704 | 1.03 | -0.48 | 704 | 1.46 | 1.01 | 704 | 3.37 | 84.7 | 0.532 | 5632 | 86.0 | 0.492 |
| ICON-D2 | 704 | 0.92 | -0.34 | 704 | 1.27 | 0.89 | 704 | 2.73 | 86.6 | 0.577 | 5632 | 87.2 | 0.518 |

## J+1 (≈ 24 h avant) | montagne (>= 800 m) | AROME + ARPEGE + ICON-EU + ICON-CH1
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 704 | 0.93 | -0.39 | 704 | 1.22 | 0.27 | 704 | 2.3 | 90.5 | 0.677 | 5632 | 88.7 | 0.56 |
| ARPEGE | 704 | 1.1 | -0.47 | 704 | 1.22 | 0.28 | 704 | 3.08 | 86.2 | 0.568 | 5632 | 86.4 | 0.507 |
| ICON-EU | 704 | 1.04 | -0.48 | 704 | 1.49 | 1.04 | 704 | 3.31 | 85.8 | 0.558 | 5632 | 86.3 | 0.495 |
| ICON-CH1 | 704 | 0.96 | -0.38 | 704 | 1.2 | 0.7 | 704 | 3.02 | 88.8 | 0.629 | 5632 | 88.1 | 0.536 |

## J+1 (≈ 24 h avant) | montagne (>= 800 m) | AROME + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 726 | 0.93 | -0.39 | 726 | 1.23 | 0.27 | 726 | 2.3 | 90.2 | 0.669 | 5808 | 88.6 | 0.556 |
| ARPEGE | 726 | 1.1 | -0.49 | 726 | 1.22 | 0.29 | 726 | 3.07 | 85.8 | 0.558 | 5808 | 86.5 | 0.508 |
| ICON-EU | 726 | 1.05 | -0.5 | 726 | 1.5 | 1.05 | 726 | 3.27 | 85.1 | 0.542 | 5808 | 86.4 | 0.496 |
| ICON-CH2 | 726 | 0.91 | -0.23 | 726 | 1.31 | 0.82 | 726 | 3.07 | 85.5 | 0.544 | 5808 | 87.3 | 0.5 |

## J+1 (≈ 24 h avant) | plaine (< 400 m) | AROME + ARPEGE + ICON-EU + ICON-D2 + ICON-CH1 + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 2105 | 0.78 | -0.15 | 2105 | 1.21 | -0.13 | 2095 | 1.57 | 89.8 | 0.644 | 16807 | 86.4 | 0.425 |
| ARPEGE | 2105 | 1.2 | -0.9 | 2105 | 1.28 | 0.05 | 2095 | 1.58 | 88.9 | 0.625 | 16807 | 85.6 | 0.427 |
| ICON-EU | 2105 | 0.97 | -0.54 | 2105 | 1.22 | 0.38 | 2095 | 1.71 | 88.5 | 0.617 | 16807 | 84.8 | 0.407 |
| ICON-D2 | 2105 | 0.78 | -0.28 | 2105 | 1.14 | 0.36 | 2095 | 1.79 | 87.4 | 0.581 | 16807 | 86.0 | 0.404 |
| ICON-CH1 | 2105 | 0.9 | -0.19 | 2105 | 1.18 | 0.18 | 2095 | 1.78 | 86.0 | 0.538 | 16807 | 86.2 | 0.394 |
| ICON-CH2 | 2105 | 0.8 | -0.24 | 2105 | 1.19 | 0.25 | 2095 | 1.89 | 83.8 | 0.474 | 16807 | 85.5 | 0.356 |

## J+1 (≈ 24 h avant) | plaine (< 400 m) | AROME + ARPEGE + ICON-EU + ICON-D2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 2173 | 0.78 | -0.17 | 2173 | 1.21 | -0.12 | 2163 | 1.55 | 89.5 | 0.635 | 17351 | 86.7 | 0.426 |
| ARPEGE | 2173 | 1.2 | -0.91 | 2173 | 1.28 | 0.05 | 2163 | 1.56 | 88.6 | 0.617 | 17351 | 85.8 | 0.428 |
| ICON-EU | 2173 | 0.98 | -0.55 | 2173 | 1.21 | 0.38 | 2163 | 1.68 | 88.2 | 0.608 | 17351 | 85.0 | 0.408 |
| ICON-D2 | 2173 | 0.78 | -0.3 | 2173 | 1.13 | 0.35 | 2163 | 1.76 | 87.0 | 0.568 | 17351 | 86.2 | 0.405 |

## J+1 (≈ 24 h avant) | plaine (< 400 m) | AROME + ARPEGE + ICON-EU + ICON-CH1
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 2365 | 0.77 | -0.17 | 2365 | 1.2 | -0.08 | 2353 | 1.57 | 89.3 | 0.625 | 18875 | 86.8 | 0.42 |
| ARPEGE | 2365 | 1.29 | -1.01 | 2365 | 1.33 | -0.0 | 2353 | 1.58 | 88.4 | 0.608 | 18875 | 85.9 | 0.421 |
| ICON-EU | 2365 | 1.05 | -0.61 | 2365 | 1.27 | 0.34 | 2353 | 1.65 | 88.4 | 0.609 | 18875 | 85.1 | 0.403 |
| ICON-CH1 | 2365 | 0.88 | -0.19 | 2365 | 1.17 | 0.2 | 2353 | 1.8 | 86.0 | 0.533 | 18875 | 86.6 | 0.393 |

## J+1 (≈ 24 h avant) | plaine (< 400 m) | AROME + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 2439 | 0.78 | -0.18 | 2439 | 1.21 | -0.07 | 2427 | 1.55 | 89.0 | 0.617 | 19467 | 87.0 | 0.421 |
| ARPEGE | 2439 | 1.29 | -1.02 | 2439 | 1.33 | 0.0 | 2427 | 1.55 | 88.2 | 0.6 | 19467 | 86.1 | 0.422 |
| ICON-EU | 2439 | 1.05 | -0.62 | 2439 | 1.26 | 0.34 | 2427 | 1.62 | 88.1 | 0.601 | 19467 | 85.4 | 0.404 |
| ICON-CH2 | 2439 | 0.8 | -0.25 | 2439 | 1.18 | 0.26 | 2427 | 1.81 | 83.5 | 0.455 | 19467 | 86.2 | 0.356 |

## J+1 (≈ 24 h avant) | Saint-Pierre-de-Chartreuse (38442008) | AROME + ARPEGE + ICON-EU + ICON-D2 + ICON-CH1 + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 31 | 0.79 | 0.11 | 31 | 1.14 | 0.12 | 31 | 2.65 | 96.8 | 0.877 | 248 | 88.7 | 0.597 |
| ARPEGE | 31 | 1.53 | 0.31 | 31 | 1.41 | 0.9 | 31 | 2.87 | 93.5 | 0.767 | 248 | 84.7 | 0.516 |
| ICON-EU | 31 | 0.96 | 0.53 | 31 | 2.17 | 2.12 | 31 | 3.73 | 93.5 | 0.767 | 248 | 85.1 | 0.523 |
| ICON-D2 | 31 | 1.04 | 0.76 | 31 | 0.99 | 0.15 | 31 | 3.35 | 93.5 | 0.767 | 248 | 89.9 | 0.641 |
| ICON-CH1 | 31 | 0.91 | 0.02 | 31 | 1.1 | 0.41 | 31 | 4.56 | 93.5 | 0.77 | 248 | 86.7 | 0.552 |
| ICON-CH2 | 31 | 1.09 | 0.66 | 31 | 1.08 | 0.32 | 31 | 3.6 | 93.5 | 0.77 | 248 | 87.9 | 0.578 |

## J+1 (≈ 24 h avant) | Saint-Pierre-de-Chartreuse (38442008) | AROME + ARPEGE + ICON-EU + ICON-D2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 32 | 0.77 | 0.1 | 32 | 1.11 | 0.13 | 32 | 2.71 | 96.9 | 0.88 | 256 | 88.7 | 0.596 |
| ARPEGE | 32 | 1.52 | 0.26 | 32 | 1.38 | 0.88 | 32 | 2.88 | 93.8 | 0.771 | 256 | 84.4 | 0.508 |
| ICON-EU | 32 | 0.97 | 0.48 | 32 | 2.2 | 2.16 | 32 | 3.67 | 93.8 | 0.771 | 256 | 85.5 | 0.534 |
| ICON-D2 | 32 | 1.02 | 0.73 | 32 | 0.97 | 0.16 | 32 | 3.29 | 93.8 | 0.771 | 256 | 89.8 | 0.639 |

## J+1 (≈ 24 h avant) | Saint-Pierre-de-Chartreuse (38442008) | AROME + ARPEGE + ICON-EU + ICON-CH1
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 32 | 0.78 | 0.1 | 32 | 1.18 | 0.2 | 32 | 2.57 | 96.9 | 0.881 | 256 | 89.1 | 0.602 |
| ARPEGE | 32 | 1.53 | 0.35 | 32 | 1.48 | 0.98 | 32 | 2.78 | 93.8 | 0.775 | 256 | 85.2 | 0.523 |
| ICON-EU | 32 | 0.94 | 0.5 | 32 | 2.22 | 2.17 | 32 | 3.61 | 93.8 | 0.775 | 256 | 85.5 | 0.53 |
| ICON-CH1 | 32 | 0.9 | 0.03 | 32 | 1.08 | 0.42 | 32 | 4.42 | 93.8 | 0.777 | 256 | 87.1 | 0.558 |

## J+1 (≈ 24 h avant) | Saint-Pierre-de-Chartreuse (38442008) | AROME + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 33 | 0.76 | 0.09 | 33 | 1.16 | 0.21 | 33 | 2.63 | 97.0 | 0.884 | 264 | 89.0 | 0.6 |
| ARPEGE | 33 | 1.52 | 0.3 | 33 | 1.45 | 0.96 | 33 | 2.8 | 93.9 | 0.78 | 264 | 84.8 | 0.515 |
| ICON-EU | 33 | 0.95 | 0.45 | 33 | 2.25 | 2.21 | 33 | 3.55 | 93.9 | 0.78 | 264 | 86.0 | 0.541 |
| ICON-CH2 | 33 | 1.14 | 0.66 | 33 | 1.08 | 0.33 | 33 | 3.52 | 93.9 | 0.782 | 264 | 88.3 | 0.582 |

## Duels J+1 | toutes | référence AROME
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-D2 | maxi | 3613 | 32 | -0.001 | [-0.042, 0.039] |
| ICON-D2 | mini | 3613 | 32 | -0.058 | [-0.105, -0.013] |
| ICON-D2 | pluie_jour | 3603 | 32 | 0.324 | [0.154, 0.501] |
| ICON-CH1 | maxi | 5277 | 44 | 0.105 | [0.073, 0.135] |
| ICON-CH1 | mini | 5277 | 44 | -0.104 | [-0.149, -0.06] |
| ICON-CH1 | pluie_jour | 5263 | 44 | 0.259 | [0.129, 0.402] |
| ICON-CH2 | maxi | 5397 | 45 | 0.002 | [-0.031, 0.033] |
| ICON-CH2 | mini | 5397 | 45 | -0.052 | [-0.091, -0.013] |
| ICON-CH2 | pluie_jour | 5383 | 45 | 0.385 | [0.212, 0.561] |

## Duels J+1 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | référence AROME
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-D2 | maxi | 512 | 32 | 0.417 | [0.37, 0.462] |
| ICON-D2 | mini | 512 | 32 | 0.109 | [0.009, 0.218] |
| ICON-D2 | pluie_jour | 511 | 32 | 0.185 | [-0.433, 0.784] |
| ICON-CH1 | maxi | 704 | 44 | 0.474 | [0.406, 0.541] |
| ICON-CH1 | mini | 704 | 44 | -0.173 | [-0.261, -0.086] |
| ICON-CH1 | pluie_jour | 703 | 44 | 0.243 | [-0.012, 0.502] |
| ICON-CH2 | maxi | 720 | 45 | 0.398 | [0.346, 0.452] |
| ICON-CH2 | mini | 720 | 45 | 0.106 | [0.038, 0.176] |
| ICON-CH2 | pluie_jour | 719 | 45 | 0.423 | [0.172, 0.687] |

## Duels J+1 | montagne (>= 800 m) | référence AROME
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-D2 | maxi | 704 | 32 | 0.006 | [-0.053, 0.065] |
| ICON-D2 | mini | 704 | 32 | 0.077 | [-0.005, 0.161] |
| ICON-D2 | pluie_jour | 704 | 32 | 0.36 | [0.056, 0.659] |
| ICON-CH1 | maxi | 968 | 44 | 0.031 | [-0.016, 0.08] |
| ICON-CH1 | mini | 968 | 44 | -0.069 | [-0.144, 0.005] |
| ICON-CH1 | pluie_jour | 968 | 44 | 0.554 | [0.298, 0.828] |
| ICON-CH2 | maxi | 990 | 45 | 0.017 | [-0.033, 0.068] |
| ICON-CH2 | mini | 990 | 45 | 0.082 | [0.024, 0.14] |
| ICON-CH2 | pluie_jour | 990 | 45 | 0.628 | [0.322, 0.998] |

## J+1 | mélange simplifié sans / avec ICON-D2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3613 | 0.8 | -0.38 | 3613 | 1.11 | 0.1 | 3603 | 1.62 | 89.7 | 0.653 | 28871 | 87.7 | 0.505 |
| avec ICON-D2 | 3613 | 0.77 | -0.37 | 3613 | 1.06 | 0.17 | 3603 | 1.6 | 89.4 | 0.645 | 28871 | 87.7 | 0.506 |

## J+1 | mélange simplifié sans / avec ICON-D2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3613 | 0.8 | -0.38 | 3613 | 1.11 | 0.1 | 3603 | 1.62 | 89.7 | 0.653 | 28871 | 87.7 | 0.505 |
| avec ICON-D2 | 3613 | 0.76 | -0.36 | 3613 | 1.04 | 0.22 | 3603 | 1.63 | 89.0 | 0.633 | 28871 | 87.7 | 0.505 |

## J+1 | mélange simplifié sans / avec ICON-CH1 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3837 | 0.81 | -0.4 | 3837 | 1.11 | 0.11 | 3825 | 1.6 | 90.0 | 0.658 | 30651 | 87.9 | 0.501 |
| avec ICON-CH1 | 3837 | 0.79 | -0.37 | 3837 | 1.07 | 0.15 | 3825 | 1.55 | 89.8 | 0.653 | 30651 | 88.0 | 0.506 |

## J+1 | mélange simplifié sans / avec ICON-CH1 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3837 | 0.81 | -0.4 | 3837 | 1.11 | 0.11 | 3825 | 1.6 | 90.0 | 0.658 | 30651 | 87.9 | 0.501 |
| avec ICON-CH1 | 3837 | 0.79 | -0.35 | 3837 | 1.05 | 0.19 | 3825 | 1.57 | 89.5 | 0.644 | 30651 | 88.2 | 0.508 |

## J+1 | mélange simplifié sans / avec ICON-CH2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3957 | 0.82 | -0.42 | 3957 | 1.11 | 0.12 | 3945 | 1.58 | 89.6 | 0.647 | 31611 | 88.0 | 0.501 |
| avec ICON-CH2 | 3957 | 0.78 | -0.39 | 3957 | 1.07 | 0.17 | 3945 | 1.55 | 89.6 | 0.645 | 31611 | 88.2 | 0.505 |

## J+1 | mélange simplifié sans / avec ICON-CH2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3957 | 0.82 | -0.42 | 3957 | 1.11 | 0.12 | 3945 | 1.58 | 89.6 | 0.647 | 31611 | 88.0 | 0.501 |
| avec ICON-CH2 | 3957 | 0.77 | -0.36 | 3957 | 1.06 | 0.2 | 3945 | 1.57 | 89.0 | 0.628 | 31611 | 88.2 | 0.505 |

## J+2 (≈ 48 h avant) | toutes | ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ARPEGE | 4077 | 1.46 | -1.0 | 4077 | 1.38 | -0.04 | 3945 | 2.2 | 86.4 | 0.562 | 32325 | 85.3 | 0.421 |
| ICON-EU | 4077 | 1.17 | -0.6 | 4077 | 1.34 | 0.41 | 3945 | 2.27 | 84.8 | 0.524 | 32325 | 84.4 | 0.397 |
| ICON-CH2 | 4077 | 1.03 | -0.21 | 4077 | 1.24 | 0.31 | 3945 | 2.51 | 83.3 | 0.468 | 32325 | 85.5 | 0.363 |

## J+2 (≈ 48 h avant) | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ARPEGE | 544 | 1.86 | -0.9 | 544 | 1.55 | -0.01 | 527 | 3.35 | 86.0 | 0.562 | 4317 | 84.1 | 0.43 |
| ICON-EU | 544 | 1.62 | -1.01 | 544 | 1.76 | 0.36 | 527 | 3.31 | 85.0 | 0.542 | 4317 | 85.4 | 0.457 |
| ICON-CH2 | 544 | 1.52 | -0.3 | 544 | 1.58 | 0.25 | 527 | 3.08 | 85.4 | 0.531 | 4317 | 87.0 | 0.447 |

## J+2 (≈ 48 h avant) | montagne (>= 800 m) | ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ARPEGE | 748 | 1.27 | -0.48 | 748 | 1.3 | 0.28 | 726 | 3.22 | 86.6 | 0.577 | 5940 | 85.8 | 0.486 |
| ICON-EU | 748 | 1.14 | -0.53 | 748 | 1.53 | 1.01 | 726 | 3.45 | 83.6 | 0.507 | 5940 | 84.6 | 0.45 |
| ICON-CH2 | 748 | 1.01 | -0.24 | 748 | 1.35 | 0.85 | 726 | 3.37 | 85.1 | 0.533 | 5940 | 86.3 | 0.463 |

## J+2 (≈ 48 h avant) | plaine (< 400 m) | ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ARPEGE | 2513 | 1.56 | -1.18 | 2513 | 1.38 | -0.09 | 2427 | 1.75 | 86.6 | 0.557 | 19905 | 85.2 | 0.389 |
| ICON-EU | 2513 | 1.2 | -0.62 | 2513 | 1.3 | 0.28 | 2427 | 1.85 | 85.7 | 0.538 | 19905 | 84.3 | 0.369 |
| ICON-CH2 | 2513 | 1.05 | -0.21 | 2513 | 1.23 | 0.17 | 2427 | 2.11 | 83.8 | 0.464 | 19905 | 85.5 | 0.323 |

## J+2 (≈ 48 h avant) | Saint-Pierre-de-Chartreuse (38442008) | ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ARPEGE | 34 | 1.9 | 0.48 | 34 | 1.53 | 1.17 | 33 | 4.27 | 93.9 | 0.78 | 270 | 83.3 | 0.479 |
| ICON-EU | 34 | 1.02 | 0.33 | 34 | 2.26 | 2.23 | 33 | 5.93 | 90.9 | 0.686 | 270 | 85.2 | 0.52 |
| ICON-CH2 | 34 | 1.14 | 0.69 | 34 | 1.16 | 0.23 | 33 | 4.16 | 90.9 | 0.692 | 270 | 87.0 | 0.544 |

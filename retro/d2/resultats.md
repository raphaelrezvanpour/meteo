# Vérification des modèles fins — 2026-12-17T21:33Z
Rétrospectif 2026-10-31 -> 2026-12-14, 120 stations ; source : fichiers ouverts Open-Meteo sur AWS (CC BY 4.0), previous_day1 / day2 ; mesures data.gouv.fr. Échéance fixe d'environ 24 h (J+1) ou 48 h (J+2), voir l'en-tête de retro_openmeteo.py.

## J+1 (≈ 24 h avant) | toutes | AROME + ARPEGE + ICON-EU + ICON-D2 + ICON-CH1 + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 3007 | 0.82 | -0.25 | 3007 | 1.19 | -0.09 | 2997 | 1.9 | 89.2 | 0.635 | 24011 | 86.8 | 0.473 |
| ARPEGE | 3007 | 1.16 | -0.78 | 3007 | 1.24 | -0.05 | 2997 | 2.24 | 87.1 | 0.586 | 24011 | 85.7 | 0.46 |
| ICON-EU | 3007 | 1.02 | -0.6 | 3007 | 1.23 | 0.4 | 2997 | 2.34 | 86.5 | 0.573 | 24011 | 85.1 | 0.443 |
| ICON-D2 | 3007 | 0.84 | -0.33 | 3007 | 1.14 | 0.43 | 2997 | 2.25 | 86.4 | 0.564 | 24011 | 86.2 | 0.448 |
| ICON-CH1 | 3007 | 0.94 | -0.28 | 3007 | 1.12 | 0.25 | 2997 | 2.25 | 86.0 | 0.551 | 24011 | 86.2 | 0.437 |
| ICON-CH2 | 3007 | 0.86 | -0.27 | 3007 | 1.17 | 0.3 | 2997 | 2.46 | 83.0 | 0.473 | 24011 | 85.2 | 0.394 |

## J+1 (≈ 24 h avant) | toutes | AROME + ARPEGE + ICON-EU + ICON-D2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 3648 | 0.81 | -0.27 | 3648 | 1.19 | -0.16 | 3638 | 1.9 | 88.3 | 0.613 | 29139 | 86.8 | 0.469 |
| ARPEGE | 3648 | 1.18 | -0.83 | 3648 | 1.26 | -0.15 | 3638 | 2.15 | 87.1 | 0.583 | 29139 | 85.7 | 0.453 |
| ICON-EU | 3648 | 1.0 | -0.6 | 3648 | 1.23 | 0.28 | 3638 | 2.24 | 85.9 | 0.558 | 29139 | 85.0 | 0.438 |
| ICON-D2 | 3648 | 0.83 | -0.36 | 3648 | 1.13 | 0.35 | 3638 | 2.23 | 85.1 | 0.531 | 29139 | 85.7 | 0.425 |

## J+1 (≈ 24 h avant) | toutes | AROME + ARPEGE + ICON-EU + ICON-CH1
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 3104 | 0.82 | -0.27 | 3104 | 1.21 | -0.07 | 3093 | 1.84 | 89.2 | 0.635 | 24781 | 87.1 | 0.473 |
| ARPEGE | 3104 | 1.18 | -0.81 | 3104 | 1.26 | -0.05 | 3093 | 2.18 | 87.3 | 0.589 | 24781 | 86.0 | 0.462 |
| ICON-EU | 3104 | 1.04 | -0.6 | 3104 | 1.25 | 0.42 | 3093 | 2.28 | 86.6 | 0.572 | 24781 | 85.3 | 0.443 |
| ICON-CH1 | 3104 | 0.94 | -0.28 | 3104 | 1.14 | 0.28 | 3093 | 2.19 | 86.3 | 0.555 | 24781 | 86.5 | 0.439 |

## J+1 (≈ 24 h avant) | toutes | AROME + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 3201 | 0.83 | -0.28 | 3201 | 1.21 | -0.07 | 3190 | 1.83 | 88.8 | 0.622 | 25557 | 87.2 | 0.473 |
| ARPEGE | 3201 | 1.18 | -0.82 | 3201 | 1.26 | -0.05 | 3190 | 2.16 | 86.9 | 0.577 | 25557 | 86.2 | 0.462 |
| ICON-EU | 3201 | 1.04 | -0.62 | 3201 | 1.25 | 0.42 | 3190 | 2.25 | 86.1 | 0.559 | 25557 | 85.5 | 0.443 |
| ICON-CH2 | 3201 | 0.87 | -0.29 | 3201 | 1.17 | 0.32 | 3190 | 2.36 | 83.0 | 0.468 | 25557 | 85.7 | 0.396 |

## J+1 (≈ 24 h avant) | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | AROME + ARPEGE + ICON-EU + ICON-D2 + ICON-CH1 + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 465 | 0.96 | -0.22 | 465 | 1.35 | -0.14 | 465 | 2.32 | 88.2 | 0.611 | 3720 | 88.2 | 0.507 |
| ARPEGE | 465 | 1.66 | -0.82 | 465 | 1.43 | -0.15 | 465 | 2.73 | 84.5 | 0.53 | 3720 | 85.2 | 0.466 |
| ICON-EU | 465 | 1.52 | -0.91 | 465 | 1.68 | 0.34 | 465 | 2.63 | 85.8 | 0.563 | 3720 | 85.5 | 0.475 |
| ICON-D2 | 465 | 1.4 | -0.52 | 465 | 1.49 | 0.44 | 465 | 2.52 | 84.7 | 0.532 | 3720 | 87.3 | 0.497 |
| ICON-CH1 | 465 | 1.45 | -0.59 | 465 | 1.33 | -0.02 | 465 | 2.63 | 87.5 | 0.595 | 3720 | 87.9 | 0.506 |
| ICON-CH2 | 465 | 1.36 | -0.39 | 465 | 1.51 | 0.18 | 465 | 2.86 | 85.8 | 0.55 | 3720 | 87.3 | 0.487 |

## J+1 (≈ 24 h avant) | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | AROME + ARPEGE + ICON-EU + ICON-D2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 480 | 0.97 | -0.24 | 480 | 1.37 | -0.14 | 480 | 2.28 | 88.3 | 0.614 | 3840 | 88.2 | 0.504 |
| ARPEGE | 480 | 1.67 | -0.84 | 480 | 1.43 | -0.14 | 480 | 2.71 | 84.0 | 0.517 | 3840 | 85.4 | 0.47 |
| ICON-EU | 480 | 1.54 | -0.95 | 480 | 1.69 | 0.34 | 480 | 2.57 | 86.0 | 0.568 | 3840 | 85.7 | 0.477 |
| ICON-D2 | 480 | 1.42 | -0.56 | 480 | 1.49 | 0.44 | 480 | 2.46 | 84.6 | 0.528 | 3840 | 87.6 | 0.501 |

## J+1 (≈ 24 h avant) | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | AROME + ARPEGE + ICON-EU + ICON-CH1
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 480 | 0.97 | -0.26 | 480 | 1.38 | -0.08 | 480 | 2.25 | 88.5 | 0.618 | 3840 | 88.4 | 0.507 |
| ARPEGE | 480 | 1.68 | -0.84 | 480 | 1.46 | -0.11 | 480 | 2.65 | 85.0 | 0.54 | 3840 | 85.6 | 0.469 |
| ICON-EU | 480 | 1.56 | -0.92 | 480 | 1.73 | 0.4 | 480 | 2.55 | 86.2 | 0.572 | 3840 | 85.8 | 0.477 |
| ICON-CH1 | 480 | 1.46 | -0.58 | 480 | 1.34 | 0.02 | 480 | 2.55 | 87.9 | 0.602 | 3840 | 88.2 | 0.507 |

## J+1 (≈ 24 h avant) | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | AROME + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 495 | 0.98 | -0.27 | 495 | 1.39 | -0.08 | 495 | 2.21 | 88.7 | 0.621 | 3960 | 88.5 | 0.505 |
| ARPEGE | 495 | 1.68 | -0.86 | 495 | 1.47 | -0.1 | 495 | 2.63 | 84.4 | 0.527 | 3960 | 85.8 | 0.472 |
| ICON-EU | 495 | 1.58 | -0.96 | 495 | 1.74 | 0.41 | 495 | 2.49 | 86.5 | 0.577 | 3960 | 86.0 | 0.479 |
| ICON-CH2 | 495 | 1.39 | -0.4 | 495 | 1.53 | 0.23 | 495 | 2.72 | 86.5 | 0.562 | 3960 | 87.6 | 0.485 |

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
| AROME | 1643 | 0.77 | -0.16 | 1643 | 1.16 | -0.2 | 1633 | 1.64 | 88.7 | 0.617 | 13099 | 85.9 | 0.417 |
| ARPEGE | 1643 | 1.21 | -0.91 | 1643 | 1.23 | -0.09 | 1633 | 1.65 | 88.3 | 0.612 | 13099 | 85.3 | 0.423 |
| ICON-EU | 1643 | 1.02 | -0.62 | 1643 | 1.16 | 0.24 | 1633 | 1.8 | 87.3 | 0.587 | 13099 | 84.5 | 0.41 |
| ICON-D2 | 1643 | 0.81 | -0.33 | 1643 | 1.11 | 0.29 | 1633 | 1.87 | 86.4 | 0.558 | 13099 | 85.7 | 0.405 |
| ICON-CH1 | 1643 | 0.94 | -0.23 | 1643 | 1.14 | 0.07 | 1633 | 1.84 | 84.9 | 0.513 | 13099 | 85.4 | 0.379 |
| ICON-CH2 | 1643 | 0.84 | -0.29 | 1643 | 1.17 | 0.14 | 1633 | 1.94 | 82.4 | 0.442 | 13099 | 84.8 | 0.343 |

## J+1 (≈ 24 h avant) | plaine (< 400 m) | AROME + ARPEGE + ICON-EU + ICON-D2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 2240 | 0.76 | -0.2 | 2240 | 1.17 | -0.28 | 2230 | 1.71 | 87.9 | 0.598 | 17875 | 86.0 | 0.428 |
| ARPEGE | 2240 | 1.23 | -0.95 | 2240 | 1.27 | -0.24 | 2230 | 1.65 | 88.3 | 0.611 | 17875 | 85.3 | 0.42 |
| ICON-EU | 2240 | 0.98 | -0.61 | 2240 | 1.17 | 0.08 | 2230 | 1.79 | 86.6 | 0.57 | 17875 | 84.6 | 0.409 |
| ICON-D2 | 2240 | 0.81 | -0.36 | 2240 | 1.09 | 0.19 | 2230 | 1.94 | 84.6 | 0.51 | 17875 | 85.0 | 0.377 |

## J+1 (≈ 24 h avant) | plaine (< 400 m) | AROME + ARPEGE + ICON-EU + ICON-CH1
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 1696 | 0.77 | -0.16 | 1696 | 1.17 | -0.19 | 1685 | 1.6 | 88.6 | 0.611 | 13517 | 86.0 | 0.416 |
| ARPEGE | 1696 | 1.23 | -0.94 | 1696 | 1.24 | -0.1 | 1685 | 1.61 | 88.2 | 0.608 | 13517 | 85.5 | 0.423 |
| ICON-EU | 1696 | 1.03 | -0.61 | 1696 | 1.17 | 0.26 | 1685 | 1.76 | 87.0 | 0.578 | 13517 | 84.7 | 0.407 |
| ICON-CH1 | 1696 | 0.94 | -0.22 | 1696 | 1.14 | 0.09 | 1685 | 1.79 | 85.0 | 0.515 | 13517 | 85.7 | 0.381 |

## J+1 (≈ 24 h avant) | plaine (< 400 m) | AROME + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| AROME | 1749 | 0.77 | -0.17 | 1749 | 1.17 | -0.19 | 1738 | 1.57 | 88.3 | 0.602 | 13941 | 86.3 | 0.417 |
| ARPEGE | 1749 | 1.23 | -0.95 | 1749 | 1.23 | -0.1 | 1738 | 1.59 | 88.0 | 0.601 | 13941 | 85.7 | 0.424 |
| ICON-EU | 1749 | 1.04 | -0.62 | 1749 | 1.17 | 0.25 | 1738 | 1.73 | 86.7 | 0.568 | 13941 | 84.9 | 0.408 |
| ICON-CH2 | 1749 | 0.85 | -0.29 | 1749 | 1.16 | 0.15 | 1738 | 1.86 | 82.3 | 0.437 | 13941 | 85.3 | 0.345 |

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
| ICON-D2 | maxi | 3648 | 32 | 0.028 | [-0.008, 0.065] |
| ICON-D2 | mini | 3648 | 32 | -0.067 | [-0.116, -0.022] |
| ICON-D2 | pluie_jour | 3638 | 32 | 0.332 | [0.177, 0.488] |
| ICON-CH1 | maxi | 4268 | 44 | 0.137 | [0.103, 0.171] |
| ICON-CH1 | mini | 4268 | 44 | -0.117 | [-0.162, -0.073] |
| ICON-CH1 | pluie_jour | 4254 | 44 | 0.266 | [0.144, 0.399] |
| ICON-CH2 | maxi | 4365 | 45 | 0.031 | [-0.002, 0.062] |
| ICON-CH2 | mini | 4365 | 45 | -0.056 | [-0.095, -0.015] |
| ICON-CH2 | pluie_jour | 4351 | 45 | 0.428 | [0.244, 0.63] |

## Duels J+1 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | référence AROME
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-D2 | maxi | 480 | 32 | 0.447 | [0.397, 0.496] |
| ICON-D2 | mini | 480 | 32 | 0.118 | [0.016, 0.229] |
| ICON-D2 | pluie_jour | 480 | 32 | 0.189 | [-0.455, 0.803] |
| ICON-CH1 | maxi | 660 | 44 | 0.484 | [0.413, 0.556] |
| ICON-CH1 | mini | 660 | 44 | -0.182 | [-0.276, -0.085] |
| ICON-CH1 | pluie_jour | 660 | 44 | 0.25 | [-0.006, 0.514] |
| ICON-CH2 | maxi | 675 | 45 | 0.417 | [0.36, 0.474] |
| ICON-CH2 | mini | 675 | 45 | 0.113 | [0.04, 0.188] |
| ICON-CH2 | pluie_jour | 675 | 45 | 0.444 | [0.185, 0.714] |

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
| sans | 3648 | 0.79 | -0.41 | 3648 | 1.08 | -0.05 | 3638 | 1.7 | 88.9 | 0.632 | 29139 | 87.4 | 0.505 |
| avec ICON-D2 | 3648 | 0.77 | -0.4 | 3648 | 1.03 | 0.03 | 3638 | 1.66 | 88.7 | 0.628 | 29139 | 87.5 | 0.507 |

## J+1 | mélange simplifié sans / avec ICON-D2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3648 | 0.79 | -0.41 | 3648 | 1.08 | -0.05 | 3638 | 1.7 | 88.9 | 0.632 | 29139 | 87.4 | 0.505 |
| avec ICON-D2 | 3648 | 0.76 | -0.39 | 3648 | 1.01 | 0.09 | 3638 | 1.68 | 88.3 | 0.617 | 29139 | 87.5 | 0.505 |

## J+1 | mélange simplifié sans / avec ICON-CH1 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3104 | 0.81 | -0.4 | 3104 | 1.09 | 0.06 | 3093 | 1.69 | 89.3 | 0.642 | 24781 | 87.7 | 0.508 |
| avec ICON-CH1 | 3104 | 0.8 | -0.38 | 3104 | 1.04 | 0.1 | 3093 | 1.62 | 89.3 | 0.643 | 24781 | 87.8 | 0.511 |

## J+1 | mélange simplifié sans / avec ICON-CH1 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3104 | 0.81 | -0.4 | 3104 | 1.09 | 0.06 | 3093 | 1.69 | 89.3 | 0.642 | 24781 | 87.7 | 0.508 |
| avec ICON-CH1 | 3104 | 0.81 | -0.36 | 3104 | 1.02 | 0.14 | 3093 | 1.64 | 89.2 | 0.639 | 24781 | 87.9 | 0.513 |

## J+1 | mélange simplifié sans / avec ICON-CH2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3201 | 0.82 | -0.42 | 3201 | 1.09 | 0.06 | 3190 | 1.67 | 88.9 | 0.632 | 25557 | 87.8 | 0.508 |
| avec ICON-CH2 | 3201 | 0.79 | -0.39 | 3201 | 1.04 | 0.11 | 3190 | 1.63 | 88.8 | 0.627 | 25557 | 87.9 | 0.511 |

## J+1 | mélange simplifié sans / avec ICON-CH2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3201 | 0.82 | -0.42 | 3201 | 1.09 | 0.06 | 3190 | 1.67 | 88.9 | 0.632 | 25557 | 87.8 | 0.508 |
| avec ICON-CH2 | 3201 | 0.78 | -0.37 | 3201 | 1.02 | 0.15 | 3190 | 1.66 | 88.3 | 0.613 | 25557 | 88.0 | 0.511 |

## J+2 (≈ 48 h avant) | toutes | ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ARPEGE | 3298 | 1.42 | -0.93 | 3298 | 1.32 | -0.11 | 3190 | 2.37 | 86.0 | 0.555 | 26136 | 85.0 | 0.428 |
| ICON-EU | 3298 | 1.16 | -0.61 | 3298 | 1.28 | 0.36 | 3190 | 2.43 | 84.1 | 0.512 | 26136 | 84.2 | 0.406 |
| ICON-CH2 | 3298 | 1.06 | -0.25 | 3298 | 1.22 | 0.27 | 3190 | 2.62 | 82.6 | 0.458 | 26136 | 85.0 | 0.367 |

## J+2 (≈ 48 h avant) | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ARPEGE | 510 | 1.91 | -0.9 | 510 | 1.56 | -0.05 | 495 | 3.4 | 85.9 | 0.56 | 4050 | 83.9 | 0.427 |
| ICON-EU | 510 | 1.67 | -1.08 | 510 | 1.8 | 0.36 | 495 | 3.29 | 84.4 | 0.53 | 4050 | 84.9 | 0.45 |
| ICON-CH2 | 510 | 1.54 | -0.34 | 510 | 1.61 | 0.23 | 495 | 3.15 | 85.1 | 0.524 | 4050 | 86.7 | 0.443 |

## J+2 (≈ 48 h avant) | montagne (>= 800 m) | ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ARPEGE | 748 | 1.27 | -0.48 | 748 | 1.3 | 0.28 | 726 | 3.22 | 86.6 | 0.577 | 5940 | 85.8 | 0.486 |
| ICON-EU | 748 | 1.14 | -0.53 | 748 | 1.53 | 1.01 | 726 | 3.45 | 83.6 | 0.507 | 5940 | 84.6 | 0.45 |
| ICON-CH2 | 748 | 1.01 | -0.24 | 748 | 1.35 | 0.85 | 726 | 3.37 | 85.1 | 0.533 | 5940 | 86.3 | 0.463 |

## J+2 (≈ 48 h avant) | plaine (< 400 m) | ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ARPEGE | 1802 | 1.51 | -1.12 | 1802 | 1.28 | -0.19 | 1738 | 1.84 | 85.7 | 0.541 | 14256 | 84.6 | 0.389 |
| ICON-EU | 1802 | 1.18 | -0.63 | 1802 | 1.2 | 0.17 | 1738 | 1.95 | 84.6 | 0.518 | 14256 | 83.9 | 0.374 |
| ICON-CH2 | 1802 | 1.1 | -0.26 | 1802 | 1.21 | 0.06 | 1738 | 2.14 | 82.3 | 0.439 | 14256 | 84.5 | 0.316 |

## J+2 (≈ 48 h avant) | Saint-Pierre-de-Chartreuse (38442008) | ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ARPEGE | 34 | 1.9 | 0.48 | 34 | 1.53 | 1.17 | 33 | 4.27 | 93.9 | 0.78 | 270 | 83.3 | 0.479 |
| ICON-EU | 34 | 1.02 | 0.33 | 34 | 2.26 | 2.23 | 33 | 5.93 | 90.9 | 0.686 | 270 | 85.2 | 0.52 |
| ICON-CH2 | 34 | 1.14 | 0.69 | 34 | 1.16 | 0.23 | 33 | 4.16 | 90.9 | 0.692 | 270 | 87.0 | 0.544 |

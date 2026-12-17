# Vérification des modèles fins — 2026-12-17T22:27Z
Bilan J+2 à J+4 2026-10-31 -> 2026-12-14, 120 stations ; source : fichiers ouverts Open-Meteo sur AWS (data_run, CC BY 4.0) ; mesures data.gouv.fr. Voir l'en-tête de retro_jours.py.

## J+2 | toutes | IFS + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 3957 | 1.29 | -0.78 | 3957 | 1.45 | 0.21 | 3945 | 2.71 | 84.3 | 0.515 | 0 | None | None |
| ARPEGE | 3957 | 1.55 | -1.01 | 3957 | 1.45 | 0.01 | 3945 | 2.7 | 85.6 | 0.54 | 0 | None | None |
| ICON-EU | 3957 | 1.28 | -0.64 | 3957 | 1.5 | 0.36 | 3945 | 2.67 | 83.7 | 0.494 | 0 | None | None |
| ICON-CH2 | 3957 | 1.13 | -0.28 | 3957 | 1.39 | 0.2 | 3945 | 2.91 | 81.5 | 0.425 | 0 | None | None |

## Duels J+2 | toutes | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 5397 | 45 | -0.214 | [-0.277, -0.15] |
| ICON-CH2 | mini | 5397 | 45 | -0.068 | [-0.118, -0.016] |
| ICON-CH2 | pluie_jour | 5383 | 45 | 0.159 | [-0.013, 0.354] |

## Duels J+2 | toutes | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 3957 | 33 | -0.153 | [-0.217, -0.089] |
| ICON-CH2 | mini | 3957 | 33 | -0.118 | [-0.166, -0.067] |
| ICON-CH2 | pluie_jour | 3945 | 33 | 0.245 | [-0.121, 0.625] |

## J+2 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | IFS + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 528 | 1.47 | -0.77 | 528 | 1.69 | -0.32 | 527 | 3.45 | 81.4 | 0.461 | 0 | None | None |
| ARPEGE | 528 | 1.91 | -0.93 | 528 | 1.63 | -0.06 | 527 | 3.92 | 82.2 | 0.473 | 0 | None | None |
| ICON-EU | 528 | 1.68 | -1.13 | 528 | 1.81 | 0.26 | 527 | 3.24 | 81.6 | 0.465 | 0 | None | None |
| ICON-CH2 | 528 | 1.67 | -0.41 | 528 | 1.68 | 0.14 | 527 | 3.49 | 85.2 | 0.53 | 0 | None | None |

## Duels J+2 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 720 | 45 | 0.099 | [-0.01, 0.216] |
| ICON-CH2 | mini | 720 | 45 | -0.081 | [-0.196, 0.028] |
| ICON-CH2 | pluie_jour | 719 | 45 | 0.04 | [-0.323, 0.404] |

## Duels J+2 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 528 | 33 | -0.008 | [-0.144, 0.144] |
| ICON-CH2 | mini | 528 | 33 | -0.131 | [-0.237, -0.023] |
| ICON-CH2 | pluie_jour | 527 | 33 | 0.247 | [-0.25, 0.759] |

## J+2 | montagne (>= 800 m) | IFS + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 726 | 1.38 | -0.92 | 726 | 1.33 | 0.03 | 726 | 3.37 | 84.4 | 0.528 | 0 | None | None |
| ARPEGE | 726 | 1.35 | -0.51 | 726 | 1.35 | 0.24 | 726 | 3.91 | 84.4 | 0.523 | 0 | None | None |
| ICON-EU | 726 | 1.19 | -0.54 | 726 | 1.55 | 0.98 | 726 | 3.81 | 82.8 | 0.487 | 0 | None | None |
| ICON-CH2 | 726 | 1.13 | -0.26 | 726 | 1.41 | 0.76 | 726 | 4.08 | 84.0 | 0.509 | 0 | None | None |

## Duels J+2 | montagne (>= 800 m) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 990 | 45 | -0.348 | [-0.433, -0.259] |
| ICON-CH2 | mini | 990 | 45 | 0.117 | [0.025, 0.209] |
| ICON-CH2 | pluie_jour | 990 | 45 | 0.549 | [0.202, 0.998] |

## Duels J+2 | montagne (>= 800 m) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 726 | 33 | -0.066 | [-0.156, 0.021] |
| ICON-CH2 | mini | 726 | 33 | -0.14 | [-0.205, -0.071] |
| ICON-CH2 | pluie_jour | 726 | 33 | 0.271 | [-0.322, 0.957] |

## J+2 | plaine (< 400 m) | IFS + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 2439 | 1.24 | -0.68 | 2439 | 1.45 | 0.29 | 2427 | 2.4 | 84.8 | 0.516 | 0 | None | None |
| ARPEGE | 2439 | 1.66 | -1.2 | 2439 | 1.46 | -0.01 | 2427 | 2.22 | 86.6 | 0.556 | 0 | None | None |
| ICON-EU | 2439 | 1.34 | -0.67 | 2439 | 1.52 | 0.21 | 2427 | 2.16 | 84.2 | 0.498 | 0 | None | None |
| ICON-CH2 | 2439 | 1.14 | -0.29 | 2439 | 1.41 | 0.04 | 2427 | 2.38 | 81.6 | 0.409 | 0 | None | None |

## Duels J+2 | plaine (< 400 m) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 3327 | 45 | -0.116 | [-0.187, -0.045] |
| ICON-CH2 | mini | 3327 | 45 | -0.051 | [-0.12, 0.017] |
| ICON-CH2 | pluie_jour | 3313 | 45 | -0.016 | [-0.159, 0.146] |

## Duels J+2 | plaine (< 400 m) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 2439 | 33 | -0.2 | [-0.277, -0.126] |
| ICON-CH2 | mini | 2439 | 33 | -0.109 | [-0.178, -0.042] |
| ICON-CH2 | pluie_jour | 2427 | 33 | 0.221 | [-0.111, 0.571] |

## J+2 | Saint-Pierre-de-Chartreuse (38442008) | IFS + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 33 | 1.18 | -0.82 | 33 | 1.48 | -1.25 | 33 | 5.91 | 87.9 | 0.607 | 0 | None | None |
| ARPEGE | 33 | 1.9 | 0.3 | 33 | 1.57 | 0.99 | 33 | 4.93 | 90.9 | 0.689 | 0 | None | None |
| ICON-EU | 33 | 1.14 | 0.3 | 33 | 2.24 | 2.15 | 33 | 4.46 | 84.8 | 0.526 | 0 | None | None |
| ICON-CH2 | 33 | 1.35 | 0.72 | 33 | 1.24 | 0.12 | 33 | 3.93 | 93.9 | 0.782 | 0 | None | None |

## Duels J+2 | Saint-Pierre-de-Chartreuse (38442008) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 45 | 45 | 0.262 | [-0.182, 0.756] |
| ICON-CH2 | mini | 45 | 45 | -0.147 | [-0.524, 0.253] |
| ICON-CH2 | pluie_jour | 45 | 45 | -2.029 | [-4.136, 0.073] |

## Duels J+2 | Saint-Pierre-de-Chartreuse (38442008) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 33 | 33 | 0.212 | [-0.048, 0.479] |
| ICON-CH2 | mini | 33 | 33 | -1.0 | [-1.431, -0.533] |
| ICON-CH2 | pluie_jour | 33 | 33 | -0.53 | [-2.215, 1.209] |

## J+2 | toutes | mélange des jours sans / avec ICON-CH2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3957 | 1.19 | -0.76 | 3957 | 1.3 | 0.24 | 3945 | 2.44 | 84.9 | 0.53 | 0 | None | None |
| avec ICON-CH2 | 3957 | 1.12 | -0.65 | 3957 | 1.26 | 0.23 | 3945 | 2.37 | 85.3 | 0.537 | 0 | None | None |

## J+2 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | mélange des jours sans / avec ICON-CH2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 528 | 1.51 | -0.97 | 528 | 1.53 | -0.0 | 527 | 3.1 | 79.5 | 0.427 | 0 | None | None |
| avec ICON-CH2 | 528 | 1.47 | -0.84 | 528 | 1.49 | 0.03 | 527 | 2.95 | 81.2 | 0.46 | 0 | None | None |

## J+2 | montagne (>= 800 m) | mélange des jours sans / avec ICON-CH2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 726 | 1.14 | -0.67 | 726 | 1.25 | 0.51 | 726 | 3.36 | 84.0 | 0.518 | 0 | None | None |
| avec ICON-CH2 | 726 | 1.08 | -0.58 | 726 | 1.22 | 0.57 | 726 | 3.35 | 85.4 | 0.549 | 0 | None | None |

## J+2 | toutes | mélange des jours sans / avec ICON-CH2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 3957 | 1.19 | -0.76 | 3957 | 1.3 | 0.24 | 3945 | 2.44 | 84.9 | 0.53 | 0 | None | None |
| avec ICON-CH2 | 3957 | 1.1 | -0.57 | 3957 | 1.25 | 0.23 | 3945 | 2.37 | 85.5 | 0.54 | 0 | None | None |

## J+2 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | mélange des jours sans / avec ICON-CH2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 528 | 1.51 | -0.97 | 528 | 1.53 | -0.0 | 527 | 3.1 | 79.5 | 0.427 | 0 | None | None |
| avec ICON-CH2 | 528 | 1.48 | -0.75 | 528 | 1.48 | 0.05 | 527 | 2.9 | 82.4 | 0.484 | 0 | None | None |

## J+2 | montagne (>= 800 m) | mélange des jours sans / avec ICON-CH2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 726 | 1.14 | -0.67 | 726 | 1.25 | 0.51 | 726 | 3.36 | 84.0 | 0.518 | 0 | None | None |
| avec ICON-CH2 | 726 | 1.06 | -0.51 | 726 | 1.22 | 0.61 | 726 | 3.4 | 85.7 | 0.555 | 0 | None | None |

## J+3 | toutes | IFS + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 4077 | 1.43 | -0.78 | 4077 | 1.63 | 0.1 | 4063 | 2.68 | 82.0 | 0.463 | 0 | None | None |
| ARPEGE | 4077 | 1.66 | -1.05 | 4077 | 1.63 | 0.04 | 4063 | 2.85 | 83.4 | 0.489 | 0 | None | None |
| ICON-EU | 4077 | 1.49 | -0.83 | 4077 | 1.69 | 0.37 | 4063 | 2.57 | 81.3 | 0.441 | 0 | None | None |
| ICON-CH2 | 4077 | 1.37 | -0.42 | 4077 | 1.55 | 0.2 | 4063 | 2.87 | 80.7 | 0.41 | 0 | None | None |

## Duels J+3 | toutes | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 5397 | 45 | -0.118 | [-0.206, -0.027] |
| ICON-CH2 | mini | 5397 | 45 | -0.08 | [-0.144, -0.019] |
| ICON-CH2 | pluie_jour | 5383 | 45 | 0.125 | [-0.046, 0.335] |

## Duels J+3 | toutes | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 4077 | 34 | -0.125 | [-0.236, -0.008] |
| ICON-CH2 | mini | 4077 | 34 | -0.139 | [-0.242, -0.044] |
| ICON-CH2 | pluie_jour | 4063 | 34 | 0.297 | [-0.045, 0.631] |

## J+3 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | IFS + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 544 | 1.65 | -0.63 | 544 | 1.85 | -0.25 | 543 | 3.41 | 80.8 | 0.441 | 0 | None | None |
| ARPEGE | 544 | 1.93 | -0.86 | 544 | 1.77 | -0.14 | 543 | 3.66 | 84.2 | 0.513 | 0 | None | None |
| ICON-EU | 544 | 1.82 | -1.24 | 544 | 1.94 | 0.31 | 543 | 3.03 | 82.3 | 0.477 | 0 | None | None |
| ICON-CH2 | 544 | 1.82 | -0.54 | 544 | 1.75 | 0.17 | 543 | 3.79 | 83.2 | 0.482 | 0 | None | None |

## Duels J+3 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 720 | 45 | 0.113 | [-0.012, 0.242] |
| ICON-CH2 | mini | 720 | 45 | -0.127 | [-0.221, -0.032] |
| ICON-CH2 | pluie_jour | 719 | 45 | 0.299 | [-0.116, 0.75] |

## Duels J+3 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 544 | 34 | -0.0 | [-0.149, 0.16] |
| ICON-CH2 | mini | 544 | 34 | -0.189 | [-0.318, -0.054] |
| ICON-CH2 | pluie_jour | 543 | 34 | 0.768 | [0.068, 1.463] |

## J+3 | montagne (>= 800 m) | IFS + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 748 | 1.53 | -0.97 | 748 | 1.48 | -0.04 | 748 | 3.43 | 83.8 | 0.513 | 0 | None | None |
| ARPEGE | 748 | 1.47 | -0.57 | 748 | 1.43 | 0.23 | 748 | 3.96 | 83.8 | 0.512 | 0 | None | None |
| ICON-EU | 748 | 1.37 | -0.72 | 748 | 1.7 | 1.05 | 748 | 3.77 | 82.0 | 0.471 | 0 | None | None |
| ICON-CH2 | 748 | 1.37 | -0.47 | 748 | 1.51 | 0.75 | 748 | 3.94 | 82.1 | 0.466 | 0 | None | None |

## Duels J+3 | montagne (>= 800 m) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 990 | 45 | -0.23 | [-0.344, -0.12] |
| ICON-CH2 | mini | 990 | 45 | 0.055 | [-0.029, 0.142] |
| ICON-CH2 | pluie_jour | 990 | 45 | 0.363 | [0.051, 0.674] |

## Duels J+3 | montagne (>= 800 m) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 748 | 34 | 0.002 | [-0.134, 0.15] |
| ICON-CH2 | mini | 748 | 34 | -0.187 | [-0.278, -0.095] |
| ICON-CH2 | pluie_jour | 748 | 34 | 0.173 | [-0.451, 0.698] |

## J+3 | plaine (< 400 m) | IFS + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 2513 | 1.37 | -0.68 | 2513 | 1.67 | 0.15 | 2499 | 2.37 | 81.5 | 0.442 | 0 | None | None |
| ARPEGE | 2513 | 1.77 | -1.22 | 2513 | 1.68 | 0.02 | 2499 | 2.41 | 83.0 | 0.47 | 0 | None | None |
| ICON-EU | 2513 | 1.57 | -0.88 | 2513 | 1.74 | 0.19 | 2499 | 2.03 | 81.3 | 0.429 | 0 | None | None |
| ICON-CH2 | 2513 | 1.39 | -0.42 | 2513 | 1.61 | 0.04 | 2499 | 2.45 | 80.9 | 0.397 | 0 | None | None |

## Duels J+3 | plaine (< 400 m) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 3327 | 45 | -0.029 | [-0.124, 0.071] |
| ICON-CH2 | mini | 3327 | 45 | -0.058 | [-0.141, 0.027] |
| ICON-CH2 | pluie_jour | 3313 | 45 | 0.051 | [-0.125, 0.25] |

## Duels J+3 | plaine (< 400 m) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 2513 | 34 | -0.176 | [-0.306, -0.039] |
| ICON-CH2 | mini | 2513 | 34 | -0.133 | [-0.263, -0.014] |
| ICON-CH2 | pluie_jour | 2499 | 34 | 0.422 | [0.072, 0.796] |

## J+3 | Saint-Pierre-de-Chartreuse (38442008) | IFS + ARPEGE + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 34 | 1.46 | -0.61 | 34 | 1.72 | -1.27 | 34 | 6.31 | 85.3 | 0.545 | 0 | None | None |
| ARPEGE | 34 | 1.63 | 0.6 | 34 | 1.68 | 0.96 | 34 | 4.86 | 91.2 | 0.698 | 0 | None | None |
| ICON-EU | 34 | 1.14 | 0.07 | 34 | 2.37 | 2.17 | 34 | 4.24 | 91.2 | 0.698 | 0 | None | None |
| ICON-CH2 | 34 | 1.4 | 0.57 | 34 | 1.27 | -0.01 | 34 | 4.49 | 91.2 | 0.7 | 0 | None | None |

## Duels J+3 | Saint-Pierre-de-Chartreuse (38442008) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 45 | 45 | 0.062 | [-0.422, 0.556] |
| ICON-CH2 | mini | 45 | 45 | -0.4 | [-0.747, -0.053] |
| ICON-CH2 | pluie_jour | 45 | 45 | -2.011 | [-4.225, -0.102] |

## Duels J+3 | Saint-Pierre-de-Chartreuse (38442008) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 34 | 34 | 0.265 | [-0.047, 0.594] |
| ICON-CH2 | mini | 34 | 34 | -1.1 | [-1.571, -0.606] |
| ICON-CH2 | pluie_jour | 34 | 34 | 0.244 | [-1.888, 2.283] |

## J+3 | toutes | mélange des jours sans / avec ICON-CH2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 4077 | 1.34 | -0.85 | 4077 | 1.45 | 0.21 | 4063 | 2.35 | 82.3 | 0.473 | 0 | None | None |
| avec ICON-CH2 | 4077 | 1.28 | -0.75 | 4077 | 1.41 | 0.21 | 4063 | 2.31 | 82.7 | 0.481 | 0 | None | None |

## J+3 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | mélange des jours sans / avec ICON-CH2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 544 | 1.6 | -0.96 | 544 | 1.67 | 0.03 | 543 | 2.98 | 81.6 | 0.466 | 0 | None | None |
| avec ICON-CH2 | 544 | 1.58 | -0.86 | 544 | 1.61 | 0.06 | 543 | 3.03 | 83.1 | 0.495 | 0 | None | None |

## J+3 | montagne (>= 800 m) | mélange des jours sans / avec ICON-CH2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 748 | 1.27 | -0.78 | 748 | 1.38 | 0.52 | 748 | 3.3 | 82.4 | 0.484 | 0 | None | None |
| avec ICON-CH2 | 748 | 1.24 | -0.71 | 748 | 1.33 | 0.58 | 748 | 3.3 | 84.0 | 0.518 | 0 | None | None |

## J+3 | toutes | mélange des jours sans / avec ICON-CH2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 4077 | 1.34 | -0.85 | 4077 | 1.45 | 0.21 | 4063 | 2.35 | 82.3 | 0.473 | 0 | None | None |
| avec ICON-CH2 | 4077 | 1.27 | -0.68 | 4077 | 1.4 | 0.21 | 4063 | 2.34 | 82.9 | 0.484 | 0 | None | None |

## J+3 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | mélange des jours sans / avec ICON-CH2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 544 | 1.6 | -0.96 | 544 | 1.67 | 0.03 | 543 | 2.98 | 81.6 | 0.466 | 0 | None | None |
| avec ICON-CH2 | 544 | 1.6 | -0.8 | 544 | 1.59 | 0.08 | 543 | 3.1 | 84.2 | 0.518 | 0 | None | None |

## J+3 | montagne (>= 800 m) | mélange des jours sans / avec ICON-CH2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 748 | 1.27 | -0.78 | 748 | 1.38 | 0.52 | 748 | 3.3 | 82.4 | 0.484 | 0 | None | None |
| avec ICON-CH2 | 748 | 1.23 | -0.66 | 748 | 1.33 | 0.61 | 748 | 3.35 | 84.1 | 0.521 | 0 | None | None |

## J+4 | toutes | IFS + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 4197 | 1.64 | -0.92 | 4197 | 1.83 | 0.0 | 4183 | 3.19 | 79.4 | 0.401 | 0 | None | None |
| ICON-EU | 4197 | 1.82 | -1.0 | 4197 | 1.9 | 0.46 | 4183 | 3.19 | 79.5 | 0.398 | 0 | None | None |
| ICON-CH2 | 4197 | 1.6 | -0.41 | 4197 | 1.69 | 0.16 | 4183 | 3.28 | 78.1 | 0.336 | 0 | None | None |

## Duels J+4 | toutes | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 5397 | 45 | -0.141 | [-0.286, 0.019] |
| ICON-CH2 | mini | 5397 | 45 | -0.117 | [-0.215, -0.016] |
| ICON-CH2 | pluie_jour | 5383 | 45 | 0.039 | [-0.327, 0.454] |

## Duels J+4 | toutes | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 4197 | 35 | -0.218 | [-0.358, -0.073] |
| ICON-CH2 | mini | 4197 | 35 | -0.214 | [-0.347, -0.085] |
| ICON-CH2 | pluie_jour | 4183 | 35 | 0.091 | [-0.399, 0.598] |

## J+4 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | IFS + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 560 | 1.79 | -0.76 | 560 | 2.02 | -0.44 | 559 | 3.97 | 78.5 | 0.389 | 0 | None | None |
| ICON-EU | 560 | 2.05 | -1.32 | 560 | 2.08 | 0.49 | 559 | 4.3 | 78.2 | 0.389 | 0 | None | None |
| ICON-CH2 | 560 | 1.94 | -0.55 | 560 | 1.79 | 0.17 | 559 | 4.1 | 82.3 | 0.44 | 0 | None | None |

## Duels J+4 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 720 | 45 | 0.015 | [-0.161, 0.206] |
| ICON-CH2 | mini | 720 | 45 | -0.203 | [-0.344, -0.062] |
| ICON-CH2 | pluie_jour | 719 | 45 | 0.038 | [-0.777, 1.004] |

## Duels J+4 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 560 | 35 | -0.114 | [-0.308, 0.107] |
| ICON-CH2 | mini | 560 | 35 | -0.291 | [-0.423, -0.151] |
| ICON-CH2 | pluie_jour | 559 | 35 | -0.2 | [-1.347, 0.964] |

## J+4 | montagne (>= 800 m) | IFS + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 770 | 1.69 | -1.1 | 770 | 1.64 | -0.13 | 770 | 4.4 | 82.3 | 0.476 | 0 | None | None |
| ICON-EU | 770 | 1.66 | -0.93 | 770 | 1.87 | 1.14 | 770 | 4.2 | 79.5 | 0.412 | 0 | None | None |
| ICON-CH2 | 770 | 1.55 | -0.6 | 770 | 1.56 | 0.73 | 770 | 4.66 | 82.2 | 0.457 | 0 | None | None |

## Duels J+4 | montagne (>= 800 m) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 990 | 45 | -0.238 | [-0.398, -0.084] |
| ICON-CH2 | mini | 990 | 45 | -0.095 | [-0.209, 0.019] |
| ICON-CH2 | pluie_jour | 990 | 45 | 0.195 | [-0.416, 0.821] |

## Duels J+4 | montagne (>= 800 m) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 770 | 35 | -0.105 | [-0.269, 0.073] |
| ICON-CH2 | mini | 770 | 35 | -0.311 | [-0.489, -0.142] |
| ICON-CH2 | pluie_jour | 770 | 35 | 0.454 | [-0.283, 1.252] |

## J+4 | plaine (< 400 m) | IFS + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 2587 | 1.6 | -0.83 | 2587 | 1.88 | 0.07 | 2573 | 2.64 | 79.1 | 0.385 | 0 | None | None |
| ICON-EU | 2587 | 1.91 | -1.04 | 2587 | 1.95 | 0.28 | 2573 | 2.81 | 79.8 | 0.395 | 0 | None | None |
| ICON-CH2 | 2587 | 1.64 | -0.36 | 2587 | 1.77 | -0.02 | 2573 | 2.6 | 77.4 | 0.297 | 0 | None | None |

## Duels J+4 | plaine (< 400 m) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 3327 | 45 | -0.042 | [-0.196, 0.13] |
| ICON-CH2 | mini | 3327 | 45 | -0.065 | [-0.192, 0.06] |
| ICON-CH2 | pluie_jour | 3313 | 45 | -0.083 | [-0.412, 0.292] |

## Duels J+4 | plaine (< 400 m) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 2587 | 35 | -0.27 | [-0.422, -0.118] |
| ICON-CH2 | mini | 2587 | 35 | -0.18 | [-0.33, -0.038] |
| ICON-CH2 | pluie_jour | 2573 | 35 | -0.208 | [-0.652, 0.239] |

## J+4 | Saint-Pierre-de-Chartreuse (38442008) | IFS + ICON-EU + ICON-CH2
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| IFS | 35 | 1.34 | -0.7 | 35 | 1.95 | -1.52 | 35 | 6.79 | 85.7 | 0.556 | 0 | None | None |
| ICON-EU | 35 | 1.15 | 0.04 | 35 | 2.46 | 2.34 | 35 | 7.88 | 82.9 | 0.489 | 0 | None | None |
| ICON-CH2 | 35 | 1.34 | 0.47 | 35 | 1.35 | -0.32 | 35 | 5.89 | 88.6 | 0.629 | 0 | None | None |

## Duels J+4 | Saint-Pierre-de-Chartreuse (38442008) | référence IFS
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 45 | 45 | 0.156 | [-0.284, 0.604] |
| ICON-CH2 | mini | 45 | 45 | -0.422 | [-0.716, -0.098] |
| ICON-CH2 | pluie_jour | 45 | 45 | -1.158 | [-3.487, 1.056] |

## Duels J+4 | Saint-Pierre-de-Chartreuse (38442008) | référence ICON-EU
| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |
|---|---|---|---|---|---|
| ICON-CH2 | maxi | 35 | 35 | 0.183 | [-0.074, 0.451] |
| ICON-CH2 | mini | 35 | 35 | -1.103 | [-1.612, -0.6] |
| ICON-CH2 | pluie_jour | 35 | 35 | -1.991 | [-4.714, 0.469] |

## J+4 | toutes | mélange des jours sans / avec ICON-CH2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 4197 | 1.63 | -0.96 | 4197 | 1.72 | 0.26 | 4183 | 2.96 | 79.4 | 0.406 | 0 | None | None |
| avec ICON-CH2 | 4197 | 1.55 | -0.82 | 4197 | 1.61 | 0.24 | 4183 | 2.81 | 80.2 | 0.42 | 0 | None | None |

## J+4 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | mélange des jours sans / avec ICON-CH2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 560 | 1.85 | -1.08 | 560 | 1.84 | 0.09 | 559 | 3.93 | 76.6 | 0.363 | 0 | None | None |
| avec ICON-CH2 | 560 | 1.78 | -0.94 | 560 | 1.71 | 0.11 | 559 | 3.78 | 78.9 | 0.405 | 0 | None | None |

## J+4 | montagne (>= 800 m) | mélange des jours sans / avec ICON-CH2 à 20 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 770 | 1.58 | -1.0 | 770 | 1.59 | 0.6 | 770 | 3.99 | 80.5 | 0.44 | 0 | None | None |
| avec ICON-CH2 | 770 | 1.49 | -0.9 | 770 | 1.48 | 0.63 | 770 | 3.94 | 80.9 | 0.446 | 0 | None | None |

## J+4 | toutes | mélange des jours sans / avec ICON-CH2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 4197 | 1.63 | -0.96 | 4197 | 1.72 | 0.26 | 4183 | 2.96 | 79.4 | 0.406 | 0 | None | None |
| avec ICON-CH2 | 4197 | 1.52 | -0.72 | 4197 | 1.58 | 0.22 | 4183 | 2.79 | 80.9 | 0.432 | 0 | None | None |

## J+4 | Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74) | mélange des jours sans / avec ICON-CH2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 560 | 1.85 | -1.08 | 560 | 1.84 | 0.09 | 559 | 3.93 | 76.6 | 0.363 | 0 | None | None |
| avec ICON-CH2 | 560 | 1.78 | -0.85 | 560 | 1.67 | 0.13 | 559 | 3.76 | 80.1 | 0.426 | 0 | None | None |

## J+4 | montagne (>= 800 m) | mélange des jours sans / avec ICON-CH2 à 35 %
| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sans | 770 | 1.58 | -1.0 | 770 | 1.59 | 0.6 | 770 | 3.99 | 80.5 | 0.44 | 0 | None | None |
| avec ICON-CH2 | 770 | 1.47 | -0.83 | 770 | 1.45 | 0.65 | 770 | 3.97 | 81.3 | 0.452 | 0 | None | None |

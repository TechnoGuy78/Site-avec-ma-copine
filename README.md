# Nos soirées à deux

Un salon de jeux pour deux, sur le même écran ou chacun sur son téléphone.

- `index.html` : tout le site (dessin, jeux, textes).
- `api/salon.js` : fait passer les coups d'un téléphone à l'autre.
- `api/entree.js` : la connexion par code secret, qui ramène chaque téléphone dans le salon du couple.
- `npm run local` : lance le site sur son ordinateur, sans base de données.

## Mise en ligne

Le site est prévu pour Vercel, avec une base **Upstash for Redis** ajoutée depuis l'onglet Storage du projet
(elle fournit `KV_REST_API_URL` et `KV_REST_API_TOKEN`). Après l'ajout de la base, il faut redéployer une fois.
Ensuite, chaque modification de la branche principale met le site à jour.

Chaque couple a son salon, désigné par le code `?s=…` du lien. Qui a ce lien peut entrer dans le salon.

Le code secret et les prénoms sont gardés dans la base de données. Ne jamais les écrire dans ce dépôt, qui est public.

# Northflank

The island's second free home, set up by hand once rather than by a blueprint like
`render.yaml`. Northflank builds the Dockerfile in this repository and serves it,
the game's own files and the rooms friends meet in on one address, so nothing has
to be built or started here.

The difference from Render's free instance is that this one does not sleep. The
difference the other way is that a card has to be added to the account before
anything can be created, and the free plan holds two services rather than one
sleeping instance per repository.

## What the free plan gives

- The Developer Sandbox plan: two services, two jobs and one database, and up to
  $20 a month of resources across them. The island asks for $12 of that at 0.5 vCPU
  and 1 GB, so it fits with room to spare.
- Always on. A room is still there when a friend looks back, until the service is
  restarted or redeployed — a container's disk is wiped when it is replaced, and
  the rooms are kept in memory and nowhere else, as they are on Render.
- A payment method is needed, to prove who is asking, and is only charged once
  resources pass the free allowance.

## Once, on Northflank

1. Make an account, then add a card under Billing → Plans and choose the
   Developer Sandbox plan.
2. Create a project — `islefall`, in the region nearest the friends who play. The
   region cannot be changed afterwards.
3. From the create menu choose Service, then **combined** service, and name it
   `islefall`.
4. Repository: this one, and the branch `main`. Every commit to it is then built
   and deployed on its own.
5. Build options: **Dockerfile**, path `./Dockerfile`, context `.` — the Dockerfile
   is at the root, so both are `.`.
6. Resources: the `nf-compute-50` plan (0.5 vCPU, 1 GB) and **one** instance. A
   second instance would keep rooms of its own, and a friend would only find the
   ones on the instance that answered them.
7. Networking: port `8080`, protocol `HTTP`, accessibility `Public`. The Dockerfile
   exposes 8080, so the port is usually found on its own; it has to be made public
   if it is not.
8. Advanced → health checks: one HTTP readiness probe, port `8080`, path `/`. The
   start screen is the whole of what the game is when nobody is in it, so it is
   what Northflank is told to ask for.
9. Environment variables: `NODE_ENV=production`. `PORT` is left alone — the
   Dockerfile sets it to 8080 and the server reads whatever it is given.
10. Create the service. The first build takes a couple of minutes.

## Where it lives

The service is given an address of the shape

```
p01--islefall--<random>.code.run
```

with a certificate made for it, so the page is on `https` and the room socket on
`wss` over the same origin — there is no mixed content to worry about. HTTP is
redirected to HTTPS.

That address is a complete copy of the game: the same island, the same save, and
rooms kept by the server that also handed out the files. Nothing in the source has
to change for it. A page opened from this address asks the island's own addresses
in `src/net.js` first, and falls back to the server it was served by only when
neither answers — so a friend on this copy and one on the island's own copy are
still in the same room. Where a host will not pass a WebSocket through, the same
room answers small HTTP requests instead, and the game plays the same.

## After that

- Every commit to `main` is built and deployed. Both can be switched off from the
  service header if a change is not wanted live yet.
- A deploy replaces the container, so rooms are lost then, exactly as they are when
  Render's free instance wakes from sleep. The island itself is never lost: it comes
  back from its seed.
- Pausing the service scales it to nothing and needs no card spent on it; resuming
  brings the first visitor back in under a minute.

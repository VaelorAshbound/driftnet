# ADR 0014: What makes two leads the same

Status: accepted (DN-63, 2026-12-25)

## Context

Many sources find the same business. Seen twice it must be one lead, or the owner writes to it twice.
But a wrong join mixes two strangers, with their notes and their status, and may write to somebody
who was dismissed. Sources give what they have: a website, a mail address, an account, or only a name.

## Options

1. **A score of how alike two leads are**, joined above a threshold. It finds the most, and is wrong
   now and then with nobody noticing. No database index can keep two of them apart in the same second.
2. **Ask the owner each time.** Never wrong, but a hundred finds a day is a hundred questions.
3. **One certain key joins, anything less asks.** A unique index decides, also in a race.
   **Chosen.**

## How

- Each sighting has at most **one identity**: its own domain, else its page on a platform, else its
  mail address, else its account, else the name that one job board gives a company. The rest are hints.
- **A lead keeps the identity it has.** One known only by a name takes the first its own item shows,
  unless another lead has it. Every later one is a hint.
- **The owner may give a lead another website** (DN-75). Then that site is its identity, and the one
  before is only a hint: it may be somebody else's. An address or an account that is its identity
  stays one, so a lead can have several.
- **A hint never joins.** It asks "Is this the same?" and says why: the profile, the address, the
  website or the name.
- **A name is no identity**, except a company's on one job board. A town can have two bakeries of one
  name, and two people can share theirs. "Confidential" names nobody.
- **Domains** come from the Public Suffix List (`tldts`) with its private part, so two shops on one
  shop builder are two leads. The list lacks some builders (WordPress.com, Squarespace and Weebly
  among them): ours, `BUILDERS`, are added to it.
- **Platforms** (`identity/platforms.ts`) say where in a link the account is. A link that doesn't say
  whose page it is (a group, a short link, a delivery service) recognises nobody, and the next key
  counts. On a site we don't know, `/@name`, `/~name`, `/users/name`, `/user/name` and `/u/name` are
  read as an account (DN-95).
- **Capitals** don't count in links and mail addresses. They do in an account's name and in a YouTube
  channel's id: there they can be another one.
- **A mail address at a site's domain only asks.** Two addresses at one provider have nothing in
  common, as neither is that site.
- **A mail service is nobody's website** (`MAIL_SERVICES`, added with DN-79). People do type
  `gmail.com` as their website. All of them would be one lead, and one who asks to be deleted would
  keep everybody with such an address out for good.

## Consequences

- A platform that isn't on our list and has its members at none of those makes one lead of all its members. The
  owner can take a lead apart; the fix is a line in `platforms.ts`. Leads that exist keep their keys,
  so a change there needs a look at what is stored.
- The words that are never an account (`groups`, `pin`, `share`) are a list too. A real account with
  such a name isn't recognised by its page: that costs a join, not a mix-up.
- One company with two websites is two leads until the owner joins them.
- `tldts` has the list built in: it is as fresh as our last update. It stays on the server.

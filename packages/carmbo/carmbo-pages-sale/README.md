# `@giltayar/carmbo-pages-sale`

Product, sales-event, sale, and supporting external-provider pages for Carmbo applications.

Connecting a sale enrolls the student only in academy courses they have not already joined, avoiding
duplicate enrollment emails.

Reimporting a Smoove list repairs an existing sale's student when both primary names are empty
(including a missing name row). Names are filled from the contact without creating another student
or sale. This is an in-place data correction: other student details and history entries remain
unchanged, and student search includes the repaired names. Existing nonempty names are not replaced.

## Public creation models

Non-HTTP consumers, such as a demo-data CLI, can import the domain creation models:

```ts
import {createProduct, NewProductSchema} from '@giltayar/carmbo-pages-sale/products'
import {createSalesEvent, NewSalesEventSchema} from '@giltayar/carmbo-pages-sale/sales-events'
import {createSale, NewSaleSchema} from '@giltayar/carmbo-pages-sale/sales'
```

These entry points also export the `NewProduct`, `NewSalesEvent`, and `NewSale` types.
Each function accepts `(record, reason, now, sql)` and returns the newly assigned numeric record
number. `reason` is an optional history reason, `now` is a `Date`, and `sql` is a postgres.js client
configured with `transform: {...postgres.camel}`. Parse untrusted input with the corresponding
schema before calling a model; the creation functions do not automatically parse it.
The schemas accept form-style picker strings (for example `"12"` or `"12: Course name"`) for
event product references and sale student/event references, transforming them to numeric IDs.
The model input types describe the parsed output and accept numeric IDs directly.

Create products before events that reference them, and students and events before sales.
Student creation is available separately from `@giltayar/carmbo-pages-student/students`.
The models maintain the same history, search data, and relationships used by the pages, with a
transaction per call. A series of calls is not an atomic batch.

`createSale` creates a manual one-time sale that is initially inactive and disconnected from
external providers. It does not charge a customer, create an invoice, enroll a student, or send
messages. Supply the existing student/event numbers and nonempty product line items; prices and
`finalSaleRevenue` are in shekels. These exports do not expose sale connection operations.
For demo data without provider activity, leave product provider links unset and pass `undefined`
for the student model's optional mailing-list integrations.

## Local start

Start the package's PostgreSQL service and local Fastify host:

```bash
pnpm start
```

Open <http://127.0.0.1:3001/sales>. Data persists until the Docker Compose service is removed. The
start lifecycle refreshes Bootstrap and HTMX assets under `start/dist` before serving them.

Stop and remove the local PostgreSQL service:

```bash
pnpm stop
```

Use `LANGUAGE=he pnpm start` for Hebrew/Liraz rendering. The Fastify and PostgreSQL ports are fixed
at `3001` and `5434`, respectively.

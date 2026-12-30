A change to the database runs while people use the old version. This plugin marks what can go wrong then, in new lines of `.sql` files:

- **Data goes away**: a table or a column is dropped, or every row changes.
- **The table waits**: an index, a check or a column type that needs all rows while nobody can write.
- **The old version breaks**: a name that it still uses is gone.

It knows how Postgres does this, and other databases differ. It says nothing about a table that is made in the same file, and it does not know how many rows yours has.

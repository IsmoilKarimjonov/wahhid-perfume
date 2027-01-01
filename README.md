# Wahhid Perfume

An online shop and an admin panel for a perfume store in Tashkent that sells perfume by the millilitre. One Node.js server runs both, with SQLite and no packages to install.

![Shop home page with a 3D bottle](docs/site.jpg)

![Admin dashboard with sample sales](docs/admin.jpg)

The interface is in Uzbek. We built it as a proposal for the store. The owner allowed us to show it, but the store doesn't run on it. Sales and stock on the screenshots are sample data, and the phone number in the code is a placeholder.

## What it does

- The catalog and prices come from the database, so a change in the admin panel shows up in the shop.
- The shop counter and the website share one stock. Confirming an order takes the perfume, bottle and box out of stock and calculates the profit.
- The panel has a point of sale with shifts and discounts, returns, supplies, stock counts, expenses, customer debts and CSV export.
- There are three roles: owner, manager and seller. Every action is written to a log.
- Telegram notifications for new orders, low stock and shift reports are optional.

![Point of sale](docs/pos.jpg)

## Run it

Node.js 22.5 or newer.

```
npm start
```

The shop is at http://localhost:3000 and the admin panel at http://localhost:3000/admin/. On the first start the server creates an owner account and writes its password to `data/admin-login.txt`. You can choose the password yourself with the `ADMIN_PASSWORD` variable.

## Security

Passwords are hashed with scrypt, sessions use HttpOnly cookies, login and orders are rate-limited, and the server recalculates every price.

## Credits

Alem designed the admin panel. Perfume names belong to their brands.

## License

The code is published for viewing. To use it in your own project, [write to us](https://t.me/izzy_admin).

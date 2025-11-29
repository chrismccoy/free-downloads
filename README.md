# Free Downloads

This is an app for sharing free downloadable templates that anyone can browse, preview, and download without an account. Visitors can search the collection, explore it by category or tag, and view a template's code before downloading it. The site owner manages templates, images, download files, and categories from a private admin panel.

## Managing Templates

- Create a new template by typing its name on the dashboard, then go straight to its editor.
- See every template in one list, with the most recently updated first.
- See each template's web address and category in the list, or a No Cat label when it has no category.
- Open a template's public page in a new tab from the list or the editor.
- Change a template's name, and its web address updates to match.
- Add a subtitle or tagline to a template.
- Add a link to a demo hosted on another website.
- Write a long description with formatting such as bold text, italics, and links.
- Fill in the description by loading a Markdown file from your device.
- Add images by dragging them onto the page or clicking to choose them, up to 10 at a time.
- Move images left or right to change their order, with the first image used as the main image.
- Remove an image after confirming with Yes or No.
- Create a screenshot of a single page template with one click, and add it as the main image.
- See an error message on the editor page when a screenshot cannot be created.
- Assign a template to a category, or leave it without one.
- Add tags by pressing Enter or typing a comma.
- Remove a tag with one click.
- Upload or replace a template's download file, with .html, .zip, and .rar files offered for selection.
- Upload images and download files of up to 100 MB each.
- See the names of chosen files before saving them.
- See whether a template has a download file, marked as Active or Empty.
- See the date and time a template was created and last updated.
- Delete a template from the list or the editor after confirming with Yes or No.
- Have a template's images and download file erased when the template is deleted.
- Have replaced download files and removed images erased from storage when you save.
- See a prompt to create your first template when the dashboard is empty.

## Template Pages

- View a large main image of each template.
- Switch the main image by clicking any thumbnail in the gallery.
- See a No Preview Available message when a template has no images.
- Read a formatted description of the template.
- See the template's name, subtitle, and date added.
- Follow links to the template's category and tags.
- Download the template with a Download Now button.
- Receive the download with a file name based on the template's name.
- See an Unavailable button when a template has no download file.
- Open a single page template in a new tab with Live Preview.
- Visit a demo on another website with External Preview when one is provided.
- Read a template's source code in a Code tab on the page.
- Try a single page template inside the page with a Preview tab.
- Copy a template's code with one click, with a short Copied confirmation.
- Download the source file from the code and preview toolbar.
- Read a note that the template is free for personal and commercial use with no attribution required.
- See a features panel listing traits such as a responsive layout and single file delivery.
- Find your way back with a trail of links to the home page and category.

## Browsing and Search

- Browse all templates on the home page, with the newest first.
- See each template as a card with its image, date added, name, subtitle, category, and tags.
- Hover over a card's images to reveal Details and Download buttons.
- See a placeholder icon on cards for templates with no images.
- Browse categories from an alphabetical sidebar with an icon beside each one.
- See the category you are viewing highlighted in the sidebar and on template cards.
- Open a page for any category, showing its name, icon, and templates.
- Open a page for any tag, showing every template that uses it.
- See the tag you are viewing highlighted on template cards.
- See templates with no category labeled as Uncategorized.
- Search templates by name or tag from the bar at the top of every public page.
- See how many results your search found.
- Clear a search with one button to return to the full list.
- Share or bookmark a search through its own web address.
- Move through long lists with numbered pages and Prev and Next buttons.
- See a clear message when a list, category, or tag has no templates.
- See a Page Not Found screen with Return Home and Go Back buttons when a page does not exist.
- Visit the website from the top menu.

## Search Engines and Sharing

- Gives each page its own title and description for search results.
- Shows a title, description, and image when a template link is shared on social media.
- Tells search engines the main address of each page to avoid duplicate listings.
- Keeps search results pages out of search engine listings.
- Asks search engines not to follow download and preview links.
- Describes each template to search engines as a free product with a price of zero.
- Gives search engines the trail of links leading to each template.
- Adds a template's tags to its page keywords.

## Admin Sign In and Navigation

- Protects the admin panel with a username and password set in the server settings.
- Sends anyone who is not signed in to the sign in page.
- Shows an Access Denied message after a wrong username or password.
- Pauses sign in for 15 minutes after 10 wrong attempts from the same address.
- Refuses to sign anyone in until both the admin username and password are set.
- Keeps you signed in for a day, also across server restarts.
- Protects every admin form against requests forged by other websites.
- Sign out with a Logout button in the admin header.
- Return to the public site from the sign in page.
- Move between the dashboard, categories, and public site from the admin menu.
- Gives every uploaded file a random name so uploads never overwrite each other.
- Accepts PNG, JPEG, GIF, WebP and AVIF files as template images.
- Shows template previews in a walled-off sandbox so their scripts cannot act on the site.

## Managing Categories

- Create a category with a name and an optional icon.
- Use a folder icon automatically when no icon is chosen.
- See all categories with their icons and web addresses.
- Edit a category's name, with its web address updating to match.
- Change a category's icon, with the current icon shown beside the field.
- Delete a category after confirming with Yes or No, which keeps its templates and shows them as Uncategorized.

## Accessibility

- Provides labels for screen readers on buttons, links, and form fields.
- Marks your current page in menus, trails of links, and page numbers.
- Announces the number of search results to screen readers.
- Describes images with text alternatives.
- Identifies the Code and Preview views as tabs for screen readers.
- Lets keyboard users move to the code panel.

## Site Settings and Data Tools

- Choose how many templates appear on each page, with 9 as the default.
- Count visits to the home, search, category, and tag pages, which needs a Plausible account.
- Import categories and templates from an older data file on the server, replacing everything currently stored, or changing nothing if the import fails.
- Spread template dates back one day at a time from today with a maintenance tool run on the server.

## Mobile and Devices

- Arranges template cards in one, two, or three columns depending on screen width.
- Keeps the search bar available on every screen size.
- Shows a footer with the site name and a GitHub link on smaller screens, where the sidebar is hidden.
- Loads card images only as they come into view.

## Running and Testing

- Start the site with `npm start`. Set `SESSION_SECRET` in `.env`: the server refuses to start without it unless `NODE_ENV=development`.
- Run the automated tests with `npm test`. They work on temporary copies of the site and never touch your real database or uploads.

### Limiting the Admin Panel to Certain Addresses

- Set `ADMIN_ALLOWED_IPS` in `.env` to a comma-separated list of IP addresses and ranges, for example `ADMIN_ALLOWED_IPS=203.0.113.4, 198.51.100.0/24, 2001:db8::/32`. Everyone else sees an "Access denied" page for `/admin` and the admin script. The public site is not affected.
- Leave it unset or empty for no restriction. A bad entry stops the server from starting.
- It needs `TRUST_PROXY` too, for example `TRUST_PROXY=1` behind one reverse proxy. The server refuses to start with a list and no `TRUST_PROXY`.
- This is only safe behind a proxy that overwrites the `X-Forwarded-For` header instead of passing the visitor's own value through.
- To reach the admin panel through an SSH tunnel, add `127.0.0.1, ::1` to the list.

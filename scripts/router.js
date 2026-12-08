// Route Management
const router = {
    currentPage: 'home',

    init() {
        this.handleNavigation();
        this.updateActiveNav();
    },

    handleNavigation(e) {
        if (e) {
            e.preventDefault();
        }

        const navLinks = document.querySelectorAll('.nav-link[data-view]');
        navLinks.forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const view = link.dataset.view;
                this.navigateTo(view);
            });
        });
    },

    navigateTo(view) {
        // Views hidden for the current role fall back to home
        if (window.dashboard && !dashboard.canView(view)) {
            view = dashboard.homeView();
        }

        const views = document.querySelectorAll('.view');
        const navLinks = document.querySelectorAll('.nav-link');

        // Hide all views
        views.forEach(v => v.classList.add('hidden'));

        // Show selected view
        const targetView = document.getElementById(`view-${view}`);
        if (targetView) {
            targetView.classList.remove('hidden');
            this.currentPage = view;
            if (view === 'team' && window.team) team.load();
            if (view === 'admin' && window.adminDashboard) adminDashboard.load();
            if (view === 'import' && window.importer) importer.load();
            if (view === 'users' && window.systemAdmin) systemAdmin.loadUsers();
            if (view === 'regions' && window.systemAdmin) systemAdmin.loadRegions();

            // Update nav links
            navLinks.forEach(link => {
                link.classList.remove('active');
                if (link.dataset.view === view) {
                    link.classList.add('active');
                }
            });
        }

        // Close mobile menu and start the new view at the top
        mobileMenu.close();
        if (typeof window.scrollTo === 'function') window.scrollTo(0, 0);
    },

    updateActiveNav() {
        const navLinks = document.querySelectorAll('.nav-link[data-view]');
        navLinks.forEach(link => {
            if (link.dataset.view === this.currentPage) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        });
    }
};

// Slide-in menu on phones (the sidebar), opened from the tab bar
const mobileMenu = {
    isOpen: false,

    init() {
        document.addEventListener('click', (e) => {
            if (e.target.closest('[data-menu-toggle]')) this.toggle();
            else if (e.target.closest('[data-menu-close]')) this.close();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.isOpen) this.close();
        });
    },

    toggle() {
        if (this.isOpen) this.close();
        else this.open();
    },

    open() {
        this.isOpen = true;
        document.querySelector('.sidebar').classList.add('open');
        document.body.classList.add('menu-open');
    },

    close() {
        const sidebar = document.querySelector('.sidebar');
        this.isOpen = false;
        if (sidebar) sidebar.classList.remove('open');
        document.body.classList.remove('menu-open');
    }
};

// Any button or link with data-nav="view" opens that view
document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-nav]');
    if (!target) return;
    e.preventDefault();
    router.navigateTo(target.dataset.nav);
});

// Initialize router
document.addEventListener('DOMContentLoaded', () => {
    router.init();
    mobileMenu.init();
});

// Export router for use in other modules
if (typeof window !== 'undefined') {
    window.router = router;
    window.mobileMenu = mobileMenu;
}

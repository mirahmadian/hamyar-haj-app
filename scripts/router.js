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

            // Update nav links
            navLinks.forEach(link => {
                link.classList.remove('active');
                if (link.dataset.view === view) {
                    link.classList.add('active');
                }
            });
        }

        // Close mobile menu
        if (window.innerWidth <= 1024) {
            mobileMenu.close();
        }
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

// Mobile menu toggle
const mobileMenu = {
    isOpen: false,

    init() {
        const hamburger = document.querySelector('.hamburger');
        if (hamburger) {
            hamburger.addEventListener('click', () => {
                this.toggle();
            });
        }
    },

    toggle() {
        const sidebar = document.querySelector('.sidebar');
        this.isOpen = !this.isOpen;

        if (this.isOpen) {
            sidebar.classList.add('open');
        } else {
            sidebar.classList.remove('open');
        }
    },

    close() {
        const sidebar = document.querySelector('.sidebar');
        this.isOpen = false;
        if (sidebar) {
            sidebar.classList.remove('open');
        }
    }
};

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

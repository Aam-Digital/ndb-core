'use strict';

customElements.define('compodoc-menu', class extends HTMLElement {
    constructor() {
        super();
        this.isNormalMode = this.getAttribute('mode') === 'normal';
    }

    connectedCallback() {
        this.render(this.isNormalMode);
    }

    render(isNormalMode) {
        let tp = lithtml.html(`
        <nav>
            <ul class="list">
                <li class="title">
                    <a href="index.html" data-type="index-link">ndb-core documentation</a>
                </li>

                <li class="divider"></li>
                ${ isNormalMode ? `<div id="book-search-input" role="search">
    <input type="text" placeholder="Type to search">
    <button type="button"
        class="search-input-clear"
        aria-label="Clear search"
        data-search-input-clear>&times;</button>
</div>
` : '' }
                <li class="chapter">
                    <a data-type="chapter-link" href="index.html"><span class="icon ion-ios-home"></span>Getting started</a>
                    <ul class="links">
                                <li class="link">
                                    <a href="overview.html" data-type="chapter-link">
                                        <span class="icon ion-ios-keypad"></span>Overview
                                    </a>
                                </li>

                            <li class="link">
                                <a href="index.html" data-type="chapter-link">
                                    <span class="icon ion-ios-paper"></span>
                                        README
                                </a>
                            </li>
                        <li class="link">
                            <a href="contributing.html"  data-type="chapter-link">
                                <span class="icon ion-ios-paper"></span>CONTRIBUTING
                            </a>
                        </li>
                        <li class="link">
                            <a href="license.html"  data-type="chapter-link">
                                <span class="icon ion-ios-paper"></span>LICENSE
                            </a>
                        </li>
                                <li class="link">
                                    <a href="architecture.html" data-type="chapter-link">
                                        <span class="icon ion-ios-git-branch"></span>Architecture
                                    </a>
                                </li>
                                <li class="link">
                                    <a href="dependencies.html" data-type="chapter-link">
                                        <span class="icon ion-ios-list"></span>Dependencies
                                    </a>
                                </li>
                                <li class="link">
                                    <a href="properties.html" data-type="chapter-link">
                                        <span class="icon ion-ios-apps"></span>Properties
                                    </a>
                                </li>

                    </ul>
                </li>
                    <li class="chapter additional">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#additional-pages"'
                            : 'data-bs-target="#xs-additional-pages"' }>
                            <span class="icon ion-ios-book"></span>
                            <span>Developer Documentation</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="additional-pages"' : 'id="xs-additional-pages"' }>
                                    <li class="link ">
                                        <a href="additional-documentation/overview.html" data-type="entity-link" data-context-id="additional">Overview</a>
                                    </li>
                                    <li class="chapter inner">
                                        <a data-type="chapter-link" href="additional-documentation/tutorial.html" data-context-id="additional">
                                            <div class="menu-toggler linked" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#additional-page-6794468a17cff7a7d0e67b442fb30e72ef3581855216dac864cc271ec89410453a51ac5332e243886355cb46945ee4cf52c90b65c4ec9af1ba2b7fc3cfaa22d7"' : 'data-bs-target="#xs-additional-page-6794468a17cff7a7d0e67b442fb30e72ef3581855216dac864cc271ec89410453a51ac5332e243886355cb46945ee4cf52c90b65c4ec9af1ba2b7fc3cfaa22d7"' }>
                                                <span class="link-name">Tutorial</span>
                                                <span class="icon ion-ios-arrow-down"></span>
                                            </div>
                                        </a>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="additional-page-6794468a17cff7a7d0e67b442fb30e72ef3581855216dac864cc271ec89410453a51ac5332e243886355cb46945ee4cf52c90b65c4ec9af1ba2b7fc3cfaa22d7"' : 'id="xs-additional-page-6794468a17cff7a7d0e67b442fb30e72ef3581855216dac864cc271ec89410453a51ac5332e243886355cb46945ee4cf52c90b65c4ec9af1ba2b7fc3cfaa22d7"' }>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/tutorial/overview-of-technologies.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Overview of Technologies</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/tutorial/setting-up-the-project.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Setting up the project</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/tutorial/using-aam-digital-(as-a-user).html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Using Aam Digital (as a user)</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/tutorial/diving-into-the-code.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Diving into the Code</a>
                                            </li>
                                        </ul>
                                    </li>
                                    <li class="chapter inner">
                                        <a data-type="chapter-link" href="additional-documentation/concepts.html" data-context-id="additional">
                                            <div class="menu-toggler linked" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#additional-page-58331cb4cbdd25099c4fb93264bac51d1fd1cd168914a2101cbfde231aa5bdb8f3e7bde9380d5ab143d6815d2b10412620dacce7ec5123a9a4f11a48d8005fb8"' : 'data-bs-target="#xs-additional-page-58331cb4cbdd25099c4fb93264bac51d1fd1cd168914a2101cbfde231aa5bdb8f3e7bde9380d5ab143d6815d2b10412620dacce7ec5123a9a4f11a48d8005fb8"' }>
                                                <span class="link-name">Concepts</span>
                                                <span class="icon ion-ios-arrow-down"></span>
                                            </div>
                                        </a>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="additional-page-58331cb4cbdd25099c4fb93264bac51d1fd1cd168914a2101cbfde231aa5bdb8f3e7bde9380d5ab143d6815d2b10412620dacce7ec5123a9a4f11a48d8005fb8"' : 'id="xs-additional-page-58331cb4cbdd25099c4fb93264bac51d1fd1cd168914a2101cbfde231aa5bdb8f3e7bde9380d5ab143d6815d2b10412620dacce7ec5123a9a4f11a48d8005fb8"' }>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/overall-architecture.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Overall Architecture</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/extendability-and-plugin-approach.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Extendability and Plugin Approach</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/entity-system.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Entity System</a>
                                            </li>
                                            <li class="link for-chapter3">
                                                <a href="additional-documentation/concepts/entity-system/entity-schema.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Entity Schema</a>
                                            </li>
                                            <li class="link for-chapter3">
                                                <a href="additional-documentation/concepts/entity-system/archiving,-anonymizing-and-deleting-entities.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Archiving, Anonymizing and Deleting Entities</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/configuration.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Configuration</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/admin-ui.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Admin UI</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/filters-and-conditions.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Filters and Conditions</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/user-roles-and-permissions.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">User Roles and Permissions</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/security.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Security</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/internationalization-(i18n).html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Internationalization (i18n)</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/ux-guidelines.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">UX Guidelines</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/documentation-structure.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Documentation Structure</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/reports.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Reports</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/external-links.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">External Links</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/template-export-(file-/-pdf-generation).html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Template Export (File / PDF Generation)</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/placeholders-in-texts.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Placeholders in Texts</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/hierarchy-of-records.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Hierarchy of Records</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/concepts/inherited-fields-and-value-automation.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Inherited Fields and Value Automation</a>
                                            </li>
                                        </ul>
                                    </li>
                                    <li class="chapter inner">
                                        <a data-type="chapter-link" href="additional-documentation/how-to-guides.html" data-context-id="additional">
                                            <div class="menu-toggler linked" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#additional-page-b0f047148a51bc3e1dd7667e9f327a64c1f35810acbee8f79503c8c240bb3716780fbb196df5d7a0927bde69416e3608502b26b7da728b480997d8593a8e0dc6"' : 'data-bs-target="#xs-additional-page-b0f047148a51bc3e1dd7667e9f327a64c1f35810acbee8f79503c8c240bb3716780fbb196df5d7a0927bde69416e3608502b26b7da728b480997d8593a8e0dc6"' }>
                                                <span class="link-name">How-To Guides</span>
                                                <span class="icon ion-ios-arrow-down"></span>
                                            </div>
                                        </a>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="additional-page-b0f047148a51bc3e1dd7667e9f327a64c1f35810acbee8f79503c8c240bb3716780fbb196df5d7a0927bde69416e3608502b26b7da728b480997d8593a8e0dc6"' : 'id="xs-additional-page-b0f047148a51bc3e1dd7667e9f327a64c1f35810acbee8f79503c8c240bb3716780fbb196df5d7a0927bde69416e3608502b26b7da728b480997d8593a8e0dc6"' }>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/development-processes.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Development Processes</a>
                                            </li>
                                            <li class="link for-chapter3">
                                                <a href="additional-documentation/how-to-guides/development-processes/write-automated-unit-tests.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Write Automated Unit Tests</a>
                                            </li>
                                            <li class="link for-chapter3">
                                                <a href="additional-documentation/how-to-guides/development-processes/review-a-pull-request.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Review a Pull Request</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/create-a-new-entity-type.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Create a New Entity Type</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/create-a-custom-view-component.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Create a custom View Component</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/create-an-entity-details-panel.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Create an Entity Details Panel</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/create-a-new-datatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Create a New Datatype</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/add-a-form-validator.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Add a Form Validator</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/end-to-end-tests.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">End-to-end tests</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/write-help-center-articles.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Write Help Center Articles</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/display-dialogs-and-notifications.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Display Dialogs and Notifications</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/display-related-entities.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Display Related Entities</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/extend-entity-lists-and-tables.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Extend Entity Lists and Tables</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/log-errors.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Log Errors</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/database:-queries-and-local-storage.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Database: Queries and Local Storage</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/generate-demo-data.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Generate Demo Data</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/how-to-guides/format-data-export.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Format Data Export</a>
                                            </li>
                                        </ul>
                                    </li>
                                    <li class="link ">
                                        <a href="additional-documentation/prerequisites.html" data-type="entity-link" data-context-id="additional">Prerequisites</a>
                                    </li>
                        </ul>
                    </li>
                    <li class="chapter modules">
                        <a data-type="chapter-link" href="modules.html">
                            <div class="menu-toggler linked" data-bs-toggle="collapse" ${ isNormalMode ?
                                'data-bs-target="#modules-links"' : 'data-bs-target="#xs-modules-links"' }>
                                <span class="icon ion-ios-archive"></span>
                                <span class="link-name">Modules</span>
                                <span class="icon ion-ios-arrow-down"></span>
                            </div>
                        </a>
                        <ul class="links collapse " ${ isNormalMode ? 'id="modules-links"' : 'id="xs-modules-links"' }>
                            <li class="link">
                                <a href="modules/AdminModule.html" data-type="entity-link" >AdminModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/AppModule.html" data-type="entity-link" >AppModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#components-links-module-AppModule-39e9c698bd27f26dfe8e3c70689ab1c8e3346c81413e174854f6b14527290b9e2d059baa4e7974ae1b4eaef9613d5ad43f680952285dcf7784a02a66c709c8d1"' : 'data-bs-target="#xs-components-links-module-AppModule-39e9c698bd27f26dfe8e3c70689ab1c8e3346c81413e174854f6b14527290b9e2d059baa4e7974ae1b4eaef9613d5ad43f680952285dcf7784a02a66c709c8d1"' }>
                                            <span class="icon ion-md-cog"></span>
                                            <span>Components</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="components-links-module-AppModule-39e9c698bd27f26dfe8e3c70689ab1c8e3346c81413e174854f6b14527290b9e2d059baa4e7974ae1b4eaef9613d5ad43f680952285dcf7784a02a66c709c8d1"' :
                                            'id="xs-components-links-module-AppModule-39e9c698bd27f26dfe8e3c70689ab1c8e3346c81413e174854f6b14527290b9e2d059baa4e7974ae1b4eaef9613d5ad43f680952285dcf7784a02a66c709c8d1"' }>
                                            <li class="link">
                                                <a href="components/AppComponent.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AppComponent</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-AppModule-39e9c698bd27f26dfe8e3c70689ab1c8e3346c81413e174854f6b14527290b9e2d059baa4e7974ae1b4eaef9613d5ad43f680952285dcf7784a02a66c709c8d1"' : 'data-bs-target="#xs-injectables-links-module-AppModule-39e9c698bd27f26dfe8e3c70689ab1c8e3346c81413e174854f6b14527290b9e2d059baa4e7974ae1b4eaef9613d5ad43f680952285dcf7784a02a66c709c8d1"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-AppModule-39e9c698bd27f26dfe8e3c70689ab1c8e3346c81413e174854f6b14527290b9e2d059baa4e7974ae1b4eaef9613d5ad43f680952285dcf7784a02a66c709c8d1"' :
                                        'id="xs-injectables-links-module-AppModule-39e9c698bd27f26dfe8e3c70689ab1c8e3346c81413e174854f6b14527290b9e2d059baa4e7974ae1b4eaef9613d5ad43f680952285dcf7784a02a66c709c8d1"' }>
                                        <li class="link">
                                            <a href="injectables/AnalyticsService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AnalyticsService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/DateAdapterWithFormatting.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >DateAdapterWithFormatting</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/KeycloakAdminService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >KeycloakAdminService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/NotificationService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >NotificationService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/AttendanceModule.html" data-type="entity-link" >AttendanceModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-AttendanceModule-502dbd4eb1d2173cc27fead9e83339bcca6b019255d538903dc1f9c25277771367d6f1ef0321a54464d562e47923027ef83f6f401226d0938d899a4077979f52"' : 'data-bs-target="#xs-injectables-links-module-AttendanceModule-502dbd4eb1d2173cc27fead9e83339bcca6b019255d538903dc1f9c25277771367d6f1ef0321a54464d562e47923027ef83f6f401226d0938d899a4077979f52"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-AttendanceModule-502dbd4eb1d2173cc27fead9e83339bcca6b019255d538903dc1f9c25277771367d6f1ef0321a54464d562e47923027ef83f6f401226d0938d899a4077979f52"' :
                                        'id="xs-injectables-links-module-AttendanceModule-502dbd4eb1d2173cc27fead9e83339bcca6b019255d538903dc1f9c25277771367d6f1ef0321a54464d562e47923027ef83f6f401226d0938d899a4077979f52"' }>
                                        <li class="link">
                                            <a href="injectables/AttendanceDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AttendanceDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/AttendanceInitService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AttendanceInitService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/AttendancePermissionGuard.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AttendancePermissionGuard</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/EventAttendanceMapDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" class="deprecated-name">EventAttendanceMapDatatype</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/BirthdayDashboardWidgetModule.html" data-type="entity-link" >BirthdayDashboardWidgetModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/BulkEditModule.html" data-type="entity-link" >BulkEditModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/ChangeHistoryModule.html" data-type="entity-link" >ChangeHistoryModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/ChildrenModule.html" data-type="entity-link" >ChildrenModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/ConfigurableEnumModule.html" data-type="entity-link" >ConfigurableEnumModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-ConfigurableEnumModule-0e0e22fc7189e55e9be312032146c9edcfbf4722559bd7007d3ace92deef06037a4d6d463ece3abe812bea070786885f98169dc8e3a183e7e818a8f69467cea7"' : 'data-bs-target="#xs-injectables-links-module-ConfigurableEnumModule-0e0e22fc7189e55e9be312032146c9edcfbf4722559bd7007d3ace92deef06037a4d6d463ece3abe812bea070786885f98169dc8e3a183e7e818a8f69467cea7"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-ConfigurableEnumModule-0e0e22fc7189e55e9be312032146c9edcfbf4722559bd7007d3ace92deef06037a4d6d463ece3abe812bea070786885f98169dc8e3a183e7e818a8f69467cea7"' :
                                        'id="xs-injectables-links-module-ConfigurableEnumModule-0e0e22fc7189e55e9be312032146c9edcfbf4722559bd7007d3ace92deef06037a4d6d463ece3abe812bea070786885f98169dc8e3a183e7e818a8f69467cea7"' }>
                                        <li class="link">
                                            <a href="injectables/ConfigurableEnumDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >ConfigurableEnumDatatype</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/ConflictResolutionModule.html" data-type="entity-link" >ConflictResolutionModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/CoreModule.html" data-type="entity-link" >CoreModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-CoreModule-56f13971a1ec1e67243a1a67a0a0931a6347dc3decc274261832889a87af67553e9453109ce23d847a58c541148bf0ab23439a5e0b1b69a47c7a4a1d77a77a8f"' : 'data-bs-target="#xs-injectables-links-module-CoreModule-56f13971a1ec1e67243a1a67a0a0931a6347dc3decc274261832889a87af67553e9453109ce23d847a58c541148bf0ab23439a5e0b1b69a47c7a4a1d77a77a8f"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-CoreModule-56f13971a1ec1e67243a1a67a0a0931a6347dc3decc274261832889a87af67553e9453109ce23d847a58c541148bf0ab23439a5e0b1b69a47c7a4a1d77a77a8f"' :
                                        'id="xs-injectables-links-module-CoreModule-56f13971a1ec1e67243a1a67a0a0931a6347dc3decc274261832889a87af67553e9453109ce23d847a58c541148bf0ab23439a5e0b1b69a47c7a4a1d77a77a8f"' }>
                                        <li class="link">
                                            <a href="injectables/BooleanDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >BooleanDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/CurrentUserSubject.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >CurrentUserSubject</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/DateDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >DateDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/DateOnlyDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >DateOnlyDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/DateRangeDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >DateRangeDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/DateWithAgeDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >DateWithAgeDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/EmailDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >EmailDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/EntityDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >EntityDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/LongTextDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >LongTextDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/MonthDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >MonthDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/NumberDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >NumberDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PercentageDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PercentageDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/SchemaEmbedArrayDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SchemaEmbedArrayDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/SchemaEmbedDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SchemaEmbedDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/SessionSubject.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SessionSubject</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/StringDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >StringDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/TranslatableTextDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TranslatableTextDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/UpdateMetadataDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >UpdateMetadataDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/UrlDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >UrlDatatype</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/CoreTestingModule.html" data-type="entity-link" >CoreTestingModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-CoreTestingModule-9dc76178cf17dca6245d9ac986bbdd76a083df92cdd482ef919fa55cb456eb4d15cf9c8412afee5f5e5b2922211dc26a66db70cd2b3824fa8227e525e0fb66c6"' : 'data-bs-target="#xs-injectables-links-module-CoreTestingModule-9dc76178cf17dca6245d9ac986bbdd76a083df92cdd482ef919fa55cb456eb4d15cf9c8412afee5f5e5b2922211dc26a66db70cd2b3824fa8227e525e0fb66c6"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-CoreTestingModule-9dc76178cf17dca6245d9ac986bbdd76a083df92cdd482ef919fa55cb456eb4d15cf9c8412afee5f5e5b2922211dc26a66db70cd2b3824fa8227e525e0fb66c6"' :
                                        'id="xs-injectables-links-module-CoreTestingModule-9dc76178cf17dca6245d9ac986bbdd76a083df92cdd482ef919fa55cb456eb4d15cf9c8412afee5f5e5b2922211dc26a66db70cd2b3824fa8227e525e0fb66c6"' }>
                                        <li class="link">
                                            <a href="injectables/ConfigurableEnumService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >ConfigurableEnumService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/EntityAbility.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >EntityAbility</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/EntitySchemaService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >EntitySchemaService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/SyncStateSubject.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SyncStateSubject</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/DashboardModule.html" data-type="entity-link" >DashboardModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/DatabaseTestingModule.html" data-type="entity-link" >DatabaseTestingModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-DatabaseTestingModule-4108dfe2638bc88f4fc908a2fdcdefd59fa048519fedee75cf97b0737ccf4e909c7f766973a308e9e95f562f5fa0e751db1f0b4659c0b3d2afcebf463706de41"' : 'data-bs-target="#xs-injectables-links-module-DatabaseTestingModule-4108dfe2638bc88f4fc908a2fdcdefd59fa048519fedee75cf97b0737ccf4e909c7f766973a308e9e95f562f5fa0e751db1f0b4659c0b3d2afcebf463706de41"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-DatabaseTestingModule-4108dfe2638bc88f4fc908a2fdcdefd59fa048519fedee75cf97b0737ccf4e909c7f766973a308e9e95f562f5fa0e751db1f0b4659c0b3d2afcebf463706de41"' :
                                        'id="xs-injectables-links-module-DatabaseTestingModule-4108dfe2638bc88f4fc908a2fdcdefd59fa048519fedee75cf97b0737ccf4e909c7f766973a308e9e95f562f5fa0e751db1f0b4659c0b3d2afcebf463706de41"' }>
                                        <li class="link">
                                            <a href="injectables/ConfigService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >ConfigService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/ConfigurableEnumService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >ConfigurableEnumService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/DeDuplicationModule.html" data-type="entity-link" >DeDuplicationModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/DemoDataModule.html" data-type="entity-link" >DemoDataModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#components-links-module-DemoDataModule-25367545310e31beb521949bad2e85842b04e90d06981295f5ae3e934fefefdfcb3bfc26b4326296660942c2ce2115a0f84470a1a929964765fbcae7d8f207bc"' : 'data-bs-target="#xs-components-links-module-DemoDataModule-25367545310e31beb521949bad2e85842b04e90d06981295f5ae3e934fefefdfcb3bfc26b4326296660942c2ce2115a0f84470a1a929964765fbcae7d8f207bc"' }>
                                            <span class="icon ion-md-cog"></span>
                                            <span>Components</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="components-links-module-DemoDataModule-25367545310e31beb521949bad2e85842b04e90d06981295f5ae3e934fefefdfcb3bfc26b4326296660942c2ce2115a0f84470a1a929964765fbcae7d8f207bc"' :
                                            'id="xs-components-links-module-DemoDataModule-25367545310e31beb521949bad2e85842b04e90d06981295f5ae3e934fefefdfcb3bfc26b4326296660942c2ce2115a0f84470a1a929964765fbcae7d8f207bc"' }>
                                            <li class="link">
                                                <a href="components/DemoDataGeneratingProgressDialogComponent.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >DemoDataGeneratingProgressDialogComponent</a>
                                            </li>
                                        </ul>
                                    </li>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-DemoDataModule-25367545310e31beb521949bad2e85842b04e90d06981295f5ae3e934fefefdfcb3bfc26b4326296660942c2ce2115a0f84470a1a929964765fbcae7d8f207bc"' : 'data-bs-target="#xs-injectables-links-module-DemoDataModule-25367545310e31beb521949bad2e85842b04e90d06981295f5ae3e934fefefdfcb3bfc26b4326296660942c2ce2115a0f84470a1a929964765fbcae7d8f207bc"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-DemoDataModule-25367545310e31beb521949bad2e85842b04e90d06981295f5ae3e934fefefdfcb3bfc26b4326296660942c2ce2115a0f84470a1a929964765fbcae7d8f207bc"' :
                                        'id="xs-injectables-links-module-DemoDataModule-25367545310e31beb521949bad2e85842b04e90d06981295f5ae3e934fefefdfcb3bfc26b4326296660942c2ce2115a0f84470a1a929964765fbcae7d8f207bc"' }>
                                        <li class="link">
                                            <a href="injectables/DemoDataInitializerService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >DemoDataInitializerService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/DemoDataService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >DemoDataService</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/EmailClientServiceModule.html" data-type="entity-link" >EmailClientServiceModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/EntityCountDashboardWidgetModule.html" data-type="entity-link" >EntityCountDashboardWidgetModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/ExternalLinksModule.html" data-type="entity-link" >ExternalLinksModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/FileModule.html" data-type="entity-link" >FileModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-FileModule-01f45bae3e6c399279370bafa5575e37d2fbc3511b99c14da4293b3de57854edcfe652f9e56267c4813a46706e62118f5e524c5193c5364f5f695fa9017411b1"' : 'data-bs-target="#xs-injectables-links-module-FileModule-01f45bae3e6c399279370bafa5575e37d2fbc3511b99c14da4293b3de57854edcfe652f9e56267c4813a46706e62118f5e524c5193c5364f5f695fa9017411b1"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-FileModule-01f45bae3e6c399279370bafa5575e37d2fbc3511b99c14da4293b3de57854edcfe652f9e56267c4813a46706e62118f5e524c5193c5364f5f695fa9017411b1"' :
                                        'id="xs-injectables-links-module-FileModule-01f45bae3e6c399279370bafa5575e37d2fbc3511b99c14da4293b3de57854edcfe652f9e56267c4813a46706e62118f5e524c5193c5364f5f695fa9017411b1"' }>
                                        <li class="link">
                                            <a href="injectables/CouchdbFileService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >CouchdbFileService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/FileDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >FileDatatype</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/MockFileService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >MockFileService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/PhotoDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >PhotoDatatype</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/HierarchyModule.html" data-type="entity-link" >HierarchyModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/ImportModule.html" data-type="entity-link" >ImportModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/LanguageModule.html" data-type="entity-link" >LanguageModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/LatestChangesModule.html" data-type="entity-link" >LatestChangesModule</a>
                                    <li class="chapter inner">
                                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#pipes-links-module-LatestChangesModule-9e898f2e2bd2d60bfd856ac8dcecb65e8339a4b814bfbd39811ba3d83a91e1c5b980d2ac87d80ac8b348787e2b99a5c55dd7a970b2c3ce250ac22966a8bd31e1"' : 'data-bs-target="#xs-pipes-links-module-LatestChangesModule-9e898f2e2bd2d60bfd856ac8dcecb65e8339a4b814bfbd39811ba3d83a91e1c5b980d2ac87d80ac8b348787e2b99a5c55dd7a970b2c3ce250ac22966a8bd31e1"' }>
                                            <span class="icon ion-md-funnel"></span>
                                            <span>Pipes</span>
                                            <span class="icon ion-ios-arrow-down"></span>
                                        </div>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="pipes-links-module-LatestChangesModule-9e898f2e2bd2d60bfd856ac8dcecb65e8339a4b814bfbd39811ba3d83a91e1c5b980d2ac87d80ac8b348787e2b99a5c55dd7a970b2c3ce250ac22966a8bd31e1"' :
                                            'id="xs-pipes-links-module-LatestChangesModule-9e898f2e2bd2d60bfd856ac8dcecb65e8339a4b814bfbd39811ba3d83a91e1c5b980d2ac87d80ac8b348787e2b99a5c55dd7a970b2c3ce250ac22966a8bd31e1"' }>
                                            <li class="link">
                                                <a href="pipes/CustomDatePipe.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >CustomDatePipe</a>
                                            </li>
                                        </ul>
                                    </li>
                            </li>
                            <li class="link">
                                <a href="modules/LocationModule.html" data-type="entity-link" >LocationModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-LocationModule-1e379ef5b404a1f0efe82c4e1bbf30883644cd9c9e499c1ea021bbe025cc6607f9156cbcbe0d7d836f8d793e3f235d7614c89c7c10a932bfd293dc939c75ba3a"' : 'data-bs-target="#xs-injectables-links-module-LocationModule-1e379ef5b404a1f0efe82c4e1bbf30883644cd9c9e499c1ea021bbe025cc6607f9156cbcbe0d7d836f8d793e3f235d7614c89c7c10a932bfd293dc939c75ba3a"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-LocationModule-1e379ef5b404a1f0efe82c4e1bbf30883644cd9c9e499c1ea021bbe025cc6607f9156cbcbe0d7d836f8d793e3f235d7614c89c7c10a932bfd293dc939c75ba3a"' :
                                        'id="xs-injectables-links-module-LocationModule-1e379ef5b404a1f0efe82c4e1bbf30883644cd9c9e499c1ea021bbe025cc6607f9156cbcbe0d7d836f8d793e3f235d7614c89c7c10a932bfd293dc939c75ba3a"' }>
                                        <li class="link">
                                            <a href="injectables/LocationDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >LocationDatatype</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/MarkdownPageModule.html" data-type="entity-link" >MarkdownPageModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/MatchingEntitiesModule.html" data-type="entity-link" >MatchingEntitiesModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/MockedTestingModule.html" data-type="entity-link" >MockedTestingModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/NotesModule.html" data-type="entity-link" >NotesModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/NotificationModule.html" data-type="entity-link" >NotificationModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/PermissionsModule.html" data-type="entity-link" >PermissionsModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-PermissionsModule-e68decb5d7b7549eda9991435e591c9f839b16d07dd085f650347d7f6d7201926ad85e04c4ecb3f0ccbebab901d1d9fcd2db1db4ffcc8d8eeeec65df2409c316"' : 'data-bs-target="#xs-injectables-links-module-PermissionsModule-e68decb5d7b7549eda9991435e591c9f839b16d07dd085f650347d7f6d7201926ad85e04c4ecb3f0ccbebab901d1d9fcd2db1db4ffcc8d8eeeec65df2409c316"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-PermissionsModule-e68decb5d7b7549eda9991435e591c9f839b16d07dd085f650347d7f6d7201926ad85e04c4ecb3f0ccbebab901d1d9fcd2db1db4ffcc8d8eeeec65df2409c316"' :
                                        'id="xs-injectables-links-module-PermissionsModule-e68decb5d7b7549eda9991435e591c9f839b16d07dd085f650347d7f6d7201926ad85e04c4ecb3f0ccbebab901d1d9fcd2db1db4ffcc8d8eeeec65df2409c316"' }>
                                        <li class="link">
                                            <a href="injectables/AbilityService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AbilityService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/EntityAbility.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >EntityAbility</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/LocalPermissionEnforcerService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >LocalPermissionEnforcerService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/NoopPermissionEnforcerService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >NoopPermissionEnforcerService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/UserRoleGuard.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >UserRoleGuard</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/ProgressDashboardWidgetModule.html" data-type="entity-link" >ProgressDashboardWidgetModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/PublicFormModule.html" data-type="entity-link" >PublicFormModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/ReportingModule.html" data-type="entity-link" >ReportingModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/SessionModule.html" data-type="entity-link" >SessionModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-SessionModule-1a365e63d4564af1b72f607735762097af64f29a4caa0c130a52c08f278edad85ae4bd7abe1a8fa3a73b38421dbca4dd3454a5313c3e450ded8b0fac71e71726"' : 'data-bs-target="#xs-injectables-links-module-SessionModule-1a365e63d4564af1b72f607735762097af64f29a4caa0c130a52c08f278edad85ae4bd7abe1a8fa3a73b38421dbca4dd3454a5313c3e450ded8b0fac71e71726"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-SessionModule-1a365e63d4564af1b72f607735762097af64f29a4caa0c130a52c08f278edad85ae4bd7abe1a8fa3a73b38421dbca4dd3454a5313c3e450ded8b0fac71e71726"' :
                                        'id="xs-injectables-links-module-SessionModule-1a365e63d4564af1b72f607735762097af64f29a4caa0c130a52c08f278edad85ae4bd7abe1a8fa3a73b38421dbca4dd3454a5313c3e450ded8b0fac71e71726"' }>
                                        <li class="link">
                                            <a href="injectables/KeycloakAuthService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >KeycloakAuthService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/LoginStateSubject.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >LoginStateSubject</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/SessionManagerService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SessionManagerService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/SyncStateSubject.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SyncStateSubject</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/ShortcutDashboardWidgetModule.html" data-type="entity-link" >ShortcutDashboardWidgetModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/SkillModule.html" data-type="entity-link" >SkillModule</a>
                            </li>
                            <li class="link">
                                <a href="modules/StorybookBaseModule.html" data-type="entity-link" >StorybookBaseModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-StorybookBaseModule-5fa990d2299534ef854e3e0919afa7b80982352c9a7e5898adc3a6b27f22a9a40eec0c3e55199a08578559d2940ff737be153f730667ead0ac4244a6cd6a7473"' : 'data-bs-target="#xs-injectables-links-module-StorybookBaseModule-5fa990d2299534ef854e3e0919afa7b80982352c9a7e5898adc3a6b27f22a9a40eec0c3e55199a08578559d2940ff737be153f730667ead0ac4244a6cd6a7473"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-StorybookBaseModule-5fa990d2299534ef854e3e0919afa7b80982352c9a7e5898adc3a6b27f22a9a40eec0c3e55199a08578559d2940ff737be153f730667ead0ac4244a6cd6a7473"' :
                                        'id="xs-injectables-links-module-StorybookBaseModule-5fa990d2299534ef854e3e0919afa7b80982352c9a7e5898adc3a6b27f22a9a40eec0c3e55199a08578559d2940ff737be153f730667ead0ac4244a6cd6a7473"' }>
                                        <li class="link">
                                            <a href="injectables/AnalyticsService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >AnalyticsService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/DatabaseResolverService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >DatabaseResolverService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/EntityActionsService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >EntityActionsService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/KeycloakAuthService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >KeycloakAuthService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/SessionSubject.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SessionSubject</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/StaticDefaultValueService.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >StaticDefaultValueService</a>
                                        </li>
                                        <li class="link">
                                            <a href="injectables/SyncStateSubject.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >SyncStateSubject</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/TabStateModule.html" data-type="entity-link" >TabStateModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#directives-links-module-TabStateModule-0540cf9faa31c31929e64865bc3b946450cae36ec472d04a01c3ab4c0fdfb4939fd95b7b3e98f89eb2824ebfe763d29ecd9fe2c438c382551055b0cdfe219d49"' : 'data-bs-target="#xs-directives-links-module-TabStateModule-0540cf9faa31c31929e64865bc3b946450cae36ec472d04a01c3ab4c0fdfb4939fd95b7b3e98f89eb2824ebfe763d29ecd9fe2c438c382551055b0cdfe219d49"' }>
                                        <span class="icon ion-md-code-working"></span>
                                        <span>Directives</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="directives-links-module-TabStateModule-0540cf9faa31c31929e64865bc3b946450cae36ec472d04a01c3ab4c0fdfb4939fd95b7b3e98f89eb2824ebfe763d29ecd9fe2c438c382551055b0cdfe219d49"' :
                                        'id="xs-directives-links-module-TabStateModule-0540cf9faa31c31929e64865bc3b946450cae36ec472d04a01c3ab4c0fdfb4939fd95b7b3e98f89eb2824ebfe763d29ecd9fe2c438c382551055b0cdfe219d49"' }>
                                        <li class="link">
                                            <a href="directives/TabStateMemoDirective.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TabStateMemoDirective</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/TemplateExportModule.html" data-type="entity-link" >TemplateExportModule</a>
                                <li class="chapter inner">
                                    <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ?
                                        'data-bs-target="#injectables-links-module-TemplateExportModule-fbba340af6366d6474ce4509956ab6cd9909a07ed140fdf97b75fe204d807a013bf36e036c6b327fa65a15abf5dbc58f5bf8065d38146391b9de009fe13433c0"' : 'data-bs-target="#xs-injectables-links-module-TemplateExportModule-fbba340af6366d6474ce4509956ab6cd9909a07ed140fdf97b75fe204d807a013bf36e036c6b327fa65a15abf5dbc58f5bf8065d38146391b9de009fe13433c0"' }>
                                        <span class="icon ion-md-arrow-round-down"></span>
                                        <span>Injectables</span>
                                        <span class="icon ion-ios-arrow-down"></span>
                                    </div>
                                    <ul class="links collapse" ${ isNormalMode ? 'id="injectables-links-module-TemplateExportModule-fbba340af6366d6474ce4509956ab6cd9909a07ed140fdf97b75fe204d807a013bf36e036c6b327fa65a15abf5dbc58f5bf8065d38146391b9de009fe13433c0"' :
                                        'id="xs-injectables-links-module-TemplateExportModule-fbba340af6366d6474ce4509956ab6cd9909a07ed140fdf97b75fe204d807a013bf36e036c6b327fa65a15abf5dbc58f5bf8065d38146391b9de009fe13433c0"' }>
                                        <li class="link">
                                            <a href="injectables/TemplateExportFileDatatype.html" data-type="entity-link" data-context="sub-entity" data-context-id="modules" >TemplateExportFileDatatype</a>
                                        </li>
                                    </ul>
                                </li>
                            </li>
                            <li class="link">
                                <a href="modules/TodosModule.html" data-type="entity-link" >TodosModule</a>
                            </li>
                </ul>
                </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#components-links"' :
                            'data-bs-target="#xs-components-links"' }>
                            <span class="icon ion-md-cog"></span>
                            <span>Components</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="components-links"' : 'id="xs-components-links"' }>
                            <li class="link">
                                <a href="components/ActivityAttendanceSectionComponent.html" data-type="entity-link" >ActivityAttendanceSectionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ActivityCardComponent.html" data-type="entity-link" >ActivityCardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AddressEditComponent.html" data-type="entity-link" >AddressEditComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AddressGpsLocationComponent.html" data-type="entity-link" >AddressGpsLocationComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AddressSearchComponent.html" data-type="entity-link" >AddressSearchComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminAiAgentComponent.html" data-type="entity-link" >AdminAiAgentComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminConfigCleanupComponent.html" data-type="entity-link" >AdminConfigCleanupComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminDashboardComponent.html" data-type="entity-link" >AdminDashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminDefaultValueComponent.html" data-type="entity-link" >AdminDefaultValueComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminDefaultValueDynamicComponent.html" data-type="entity-link" >AdminDefaultValueDynamicComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminDefaultValueStaticComponent.html" data-type="entity-link" >AdminDefaultValueStaticComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminDisplayConditionButtonComponent.html" data-type="entity-link" >AdminDisplayConditionButtonComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminEditDescriptionOnlyFieldComponent.html" data-type="entity-link" >AdminEditDescriptionOnlyFieldComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminEmbeddedArrayDataComponent.html" data-type="entity-link" >AdminEmbeddedArrayDataComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminEntityComponent.html" data-type="entity-link" >AdminEntityComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminEntityDetailsComponent.html" data-type="entity-link" >AdminEntityDetailsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminEntityFieldComponent.html" data-type="entity-link" >AdminEntityFieldComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminEntityFormComponent.html" data-type="entity-link" >AdminEntityFormComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminEntityGeneralSettingsComponent.html" data-type="entity-link" >AdminEntityGeneralSettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminEntityLinkedRecordsComponent.html" data-type="entity-link" >AdminEntityLinkedRecordsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminEntityListComponent.html" data-type="entity-link" >AdminEntityListComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminEntityPanelComponentComponent.html" data-type="entity-link" >AdminEntityPanelComponentComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminEntityTypesComponent.html" data-type="entity-link" >AdminEntityTypesComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminHierarchyFieldsComponent.html" data-type="entity-link" >AdminHierarchyFieldsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminInheritedFieldComponent.html" data-type="entity-link" >AdminInheritedFieldComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminListManagerComponent.html" data-type="entity-link" >AdminListManagerComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminMatchingEntitiesComponent.html" data-type="entity-link" >AdminMatchingEntitiesComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminMenuComponent.html" data-type="entity-link" >AdminMenuComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminMenuItemComponent.html" data-type="entity-link" >AdminMenuItemComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminMenuItemDetailsComponent.html" data-type="entity-link" >AdminMenuItemDetailsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminNoteDetailsComponent.html" data-type="entity-link" >AdminNoteDetailsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminOverviewComponent.html" data-type="entity-link" >AdminOverviewComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminPrimaryActionComponent.html" data-type="entity-link" >AdminPrimaryActionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminRelatedEntityDetailsComponent.html" data-type="entity-link" >AdminRelatedEntityDetailsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminRoleDetailsComponent.html" data-type="entity-link" >AdminRoleDetailsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminRolesListComponent.html" data-type="entity-link" >AdminRolesListComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminSearchableCheckboxComponent.html" data-type="entity-link" >AdminSearchableCheckboxComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminSectionHeaderComponent.html" data-type="entity-link" >AdminSectionHeaderComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminTabsComponent.html" data-type="entity-link" >AdminTabsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdminWidgetDialogComponent.html" data-type="entity-link" >AdminWidgetDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AdvancedFeaturesComponent.html" data-type="entity-link" >AdvancedFeaturesComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AffectedEntityValueComponent.html" data-type="entity-link" >AffectedEntityValueComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AlertStoriesHelperComponent.html" data-type="entity-link" >AlertStoriesHelperComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AnonymizeOptionsComponent.html" data-type="entity-link" >AnonymizeOptionsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ApiClientCredentialsDialogComponent.html" data-type="entity-link" >ApiClientCredentialsDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ApiClientListComponent.html" data-type="entity-link" >ApiClientListComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ApiClientScopeSelectionComponent.html" data-type="entity-link" >ApiClientScopeSelectionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ApplicationLoadingComponent.html" data-type="entity-link" >ApplicationLoadingComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AppVersionComponent.html" data-type="entity-link" >AppVersionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AssistantButtonComponent.html" data-type="entity-link" >AssistantButtonComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AssistantDialogComponent.html" data-type="entity-link" >AssistantDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AttendanceAdditionalConfigComponent.html" data-type="entity-link" >AttendanceAdditionalConfigComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AttendanceBlockComponent.html" data-type="entity-link" >AttendanceBlockComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AttendanceCalendarComponent.html" data-type="entity-link" >AttendanceCalendarComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AttendanceDayBlockComponent.html" data-type="entity-link" >AttendanceDayBlockComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AttendanceDetailsComponent.html" data-type="entity-link" >AttendanceDetailsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AttendanceManagerComponent.html" data-type="entity-link" >AttendanceManagerComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AttendanceSummaryComponent.html" data-type="entity-link" >AttendanceSummaryComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AttendanceWeekDashboardComponent.html" data-type="entity-link" >AttendanceWeekDashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AttendanceWeekDashboardSettingsComponent.html" data-type="entity-link" >AttendanceWeekDashboardSettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AutomatedFieldMappingComponent.html" data-type="entity-link" >AutomatedFieldMappingComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/AutomatedFieldUpdateComponent.html" data-type="entity-link" >AutomatedFieldUpdateComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/BackgroundProcessingIndicatorComponent.html" data-type="entity-link" >BackgroundProcessingIndicatorComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/BasicAutocompleteComponent.html" data-type="entity-link" >BasicAutocompleteComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/BetaFeatureComponent.html" data-type="entity-link" >BetaFeatureComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/BirthdayDashboardComponent.html" data-type="entity-link" >BirthdayDashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/BirthdayDashboardSettingsComponent.html" data-type="entity-link" >BirthdayDashboardSettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/BulkLinkExternalProfilesComponent.html" data-type="entity-link" >BulkLinkExternalProfilesComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/BulkMergeRecordsComponent.html" data-type="entity-link" >BulkMergeRecordsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ChangeHistoryActionBadgeComponent.html" data-type="entity-link" >ChangeHistoryActionBadgeComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ChangeHistoryChangedFieldsComponent.html" data-type="entity-link" >ChangeHistoryChangedFieldsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ChangeHistoryDialogComponent.html" data-type="entity-link" >ChangeHistoryDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ChangeHistoryListComponent.html" data-type="entity-link" >ChangeHistoryListComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ChangelogComponent.html" data-type="entity-link" >ChangelogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ChooseUseCaseComponent.html" data-type="entity-link" >ChooseUseCaseComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ColorInputComponent.html" data-type="entity-link" >ColorInputComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ComingSoonComponent.html" data-type="entity-link" >ComingSoonComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/CompareRevComponent.html" data-type="entity-link" >CompareRevComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConditionalColorConfigComponent.html" data-type="entity-link" >ConditionalColorConfigComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConditionalColorSectionComponent.html" data-type="entity-link" >ConditionalColorSectionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConditionEditorDialogComponent.html" data-type="entity-link" >ConditionEditorDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConditionsEditorComponent.html" data-type="entity-link" >ConditionsEditorComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConfigurableEnumAdditionalConfigComponent.html" data-type="entity-link" >ConfigurableEnumAdditionalConfigComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConfigurableEnumCleanupComponent.html" data-type="entity-link" >ConfigurableEnumCleanupComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConfigureEntityFieldValidatorComponent.html" data-type="entity-link" >ConfigureEntityFieldValidatorComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConfigureEnumPopupComponent.html" data-type="entity-link" >ConfigureEnumPopupComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConfigureFieldAdditionalComponent.html" data-type="entity-link" >ConfigureFieldAdditionalComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConfigureTranslationsPopupComponent.html" data-type="entity-link" >ConfigureTranslationsPopupComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConfirmationDialogComponent.html" data-type="entity-link" >ConfirmationDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ConflictResolutionListComponent.html" data-type="entity-link" >ConflictResolutionListComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ContextAwareAssistantComponent.html" data-type="entity-link" >ContextAwareAssistantComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/CreateApiClientDialogComponent.html" data-type="entity-link" >CreateApiClientDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/CustomFormLinkButtonComponent.html" data-type="entity-link" >CustomFormLinkButtonComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/CustomIntervalComponent.html" data-type="entity-link" >CustomIntervalComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DashboardComponent.html" data-type="entity-link" >DashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DashboardListWidgetComponent.html" data-type="entity-link" >DashboardListWidgetComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DashboardWidgetComponent.html" data-type="entity-link" >DashboardWidgetComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DataPrivacyComponent.html" data-type="entity-link" >DataPrivacyComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DateImportConfigComponent.html" data-type="entity-link" >DateImportConfigComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DateImportDialogComponent.html" data-type="entity-link" >DateImportDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DateRangeAdditionalConfigComponent.html" data-type="entity-link" >DateRangeAdditionalConfigComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DateRangeFilterComponent.html" data-type="entity-link" >DateRangeFilterComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DateRangeFilterPanelComponent.html" data-type="entity-link" >DateRangeFilterPanelComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DateValidatorSettingComponent.html" data-type="entity-link" >DateValidatorSettingComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DialogButtonsComponent.html" data-type="entity-link" >DialogButtonsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DialogCloseComponent.html" data-type="entity-link" >DialogCloseComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DialogViewComponent.html" data-type="entity-link" >DialogViewComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisabledWrapperComponent.html" data-type="entity-link" >DisabledWrapperComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DiscreteImportConfigComponent.html" data-type="entity-link" >DiscreteImportConfigComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DiscreteImportDialogComponent.html" data-type="entity-link" >DiscreteImportDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayAgeComponent.html" data-type="entity-link" >DisplayAgeComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayAttendanceComponent.html" data-type="entity-link" >DisplayAttendanceComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayAuditRecordComponent.html" data-type="entity-link" >DisplayAuditRecordComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayAuditTimestampComponent.html" data-type="entity-link" >DisplayAuditTimestampComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayAuditUserComponent.html" data-type="entity-link" >DisplayAuditUserComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayCalculatedValueComponent.html" data-type="entity-link" >DisplayCalculatedValueComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayCheckmarkComponent.html" data-type="entity-link" >DisplayCheckmarkComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayConfigurableEnumComponent.html" data-type="entity-link" >DisplayConfigurableEnumComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayDateComponent.html" data-type="entity-link" >DisplayDateComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayDateRangeComponent.html" data-type="entity-link" >DisplayDateRangeComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayDescriptionOnlyComponent.html" data-type="entity-link" >DisplayDescriptionOnlyComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayEmailComponent.html" data-type="entity-link" >DisplayEmailComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayEntityComponent.html" data-type="entity-link" >DisplayEntityComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayEntityTypeComponent.html" data-type="entity-link" >DisplayEntityTypeComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayImgComponent.html" data-type="entity-link" >DisplayImgComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayLongTextComponent.html" data-type="entity-link" >DisplayLongTextComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayMonthComponent.html" data-type="entity-link" >DisplayMonthComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayParticipantsCountComponent.html" data-type="entity-link" >DisplayParticipantsCountComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayPercentageComponent.html" data-type="entity-link" >DisplayPercentageComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayRecurringIntervalComponent.html" data-type="entity-link" >DisplayRecurringIntervalComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayRelatedEmbeddedFieldComponent.html" data-type="entity-link" >DisplayRelatedEmbeddedFieldComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplaySchemaEmbedArrayComponent.html" data-type="entity-link" >DisplaySchemaEmbedArrayComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayTextComponent.html" data-type="entity-link" >DisplayTextComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayTodoCompletionComponent.html" data-type="entity-link" >DisplayTodoCompletionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayTranslatableTextComponent.html" data-type="entity-link" >DisplayTranslatableTextComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayUnitComponent.html" data-type="entity-link" >DisplayUnitComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DisplayUrlComponent.html" data-type="entity-link" >DisplayUrlComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DynamicEditComponent.html" data-type="entity-link" >DynamicEditComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditAgeComponent.html" data-type="entity-link" >EditAgeComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditApiClientScopesDialogComponent.html" data-type="entity-link" >EditApiClientScopesDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditAttendanceComponent.html" data-type="entity-link" >EditAttendanceComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditAvailableLocalesComponent.html" data-type="entity-link" >EditAvailableLocalesComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditBooleanComponent.html" data-type="entity-link" >EditBooleanComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditConditionComponent.html" data-type="entity-link" >EditConditionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditConfigurableEnumComponent.html" data-type="entity-link" >EditConfigurableEnumComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditDateComponent.html" data-type="entity-link" >EditDateComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditDateFormatComponent.html" data-type="entity-link" >EditDateFormatComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditDateRangeComponent.html" data-type="entity-link" >EditDateRangeComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditEmailComponent.html" data-type="entity-link" >EditEmailComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditEntityComponent.html" data-type="entity-link" >EditEntityComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditEntityTypeComponent.html" data-type="entity-link" >EditEntityTypeComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditExternalProfileLinkComponent.html" data-type="entity-link" >EditExternalProfileLinkComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditFileComponent.html" data-type="entity-link" >EditFileComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditImportColumnMappingComponent.html" data-type="entity-link" >EditImportColumnMappingComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditJsonComponent.html" data-type="entity-link" >EditJsonComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditLegacyAttendanceComponent.html" data-type="entity-link" class="deprecated-name">EditLegacyAttendanceComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditLocationComponent.html" data-type="entity-link" >EditLocationComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditLongTextComponent.html" data-type="entity-link" >EditLongTextComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditMatchingEntitySideComponent.html" data-type="entity-link" >EditMatchingEntitySideComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditMonthComponent.html" data-type="entity-link" >EditMonthComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditNewMatchActionComponent.html" data-type="entity-link" >EditNewMatchActionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditNumberComponent.html" data-type="entity-link" >EditNumberComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditPhotoComponent.html" data-type="entity-link" >EditPhotoComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditPrefilledValuesComponent.html" data-type="entity-link" >EditPrefilledValuesComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditProgressDashboardComponent.html" data-type="entity-link" >EditProgressDashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditPublicFormColumnsComponent.html" data-type="entity-link" >EditPublicFormColumnsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditPublicFormRelatedEntitiesComponent.html" data-type="entity-link" >EditPublicFormRelatedEntitiesComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditPublicformRouteComponent.html" data-type="entity-link" >EditPublicformRouteComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditRecurringIntervalComponent.html" data-type="entity-link" >EditRecurringIntervalComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditReportDefinitionComponent.html" data-type="entity-link" >EditReportDefinitionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditReportModeComponent.html" data-type="entity-link" >EditReportModeComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditReportPeriodToggleComponent.html" data-type="entity-link" >EditReportPeriodToggleComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditSchemaEmbedArrayComponent.html" data-type="entity-link" >EditSchemaEmbedArrayComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditTemplateExportFileComponent.html" data-type="entity-link" >EditTemplateExportFileComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditTemplateExportRelatedRecordsComponent.html" data-type="entity-link" >EditTemplateExportRelatedRecordsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditTextComponent.html" data-type="entity-link" >EditTextComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditTextWithAutocompleteComponent.html" data-type="entity-link" >EditTextWithAutocompleteComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditTodoCompletionComponent.html" data-type="entity-link" >EditTodoCompletionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EditUrlComponent.html" data-type="entity-link" >EditUrlComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EmailTemplateSelectionDialogComponent.html" data-type="entity-link" >EmailTemplateSelectionDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EmbeddedArrayDataComponent.html" data-type="entity-link" >EmbeddedArrayDataComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntitiesTableComponent.html" data-type="entity-link" >EntitiesTableComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityActionsMenuComponent.html" data-type="entity-link" >EntityActionsMenuComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityAdditionalConfigComponent.html" data-type="entity-link" >EntityAdditionalConfigComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityArchivedInfoComponent.html" data-type="entity-link" >EntityArchivedInfoComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityBlockComponent.html" data-type="entity-link" >EntityBlockComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityBulkActionsComponent.html" data-type="entity-link" >EntityBulkActionsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityBulkEditComponent.html" data-type="entity-link" >EntityBulkEditComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityCountDashboardComponent.html" data-type="entity-link" >EntityCountDashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityCountDashboardSettingsComponent.html" data-type="entity-link" >EntityCountDashboardSettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityCreateButtonComponent.html" data-type="entity-link" >EntityCreateButtonComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityDetailsComponent.html" data-type="entity-link" >EntityDetailsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityFieldEditComponent.html" data-type="entity-link" >EntityFieldEditComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityFieldLabelComponent.html" data-type="entity-link" >EntityFieldLabelComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityFieldSelectComponent.html" data-type="entity-link" >EntityFieldSelectComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityFieldsMenuComponent.html" data-type="entity-link" >EntityFieldsMenuComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityFieldViewComponent.html" data-type="entity-link" >EntityFieldViewComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityFormComponent.html" data-type="entity-link" >EntityFormComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityImportConfigComponent.html" data-type="entity-link" >EntityImportConfigComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityListComponent.html" data-type="entity-link" >EntityListComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityTypeSelectComponent.html" data-type="entity-link" >EntityTypeSelectComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EntityUserComponent.html" data-type="entity-link" >EntityUserComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ErrorHintComponent.html" data-type="entity-link" >ErrorHintComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ExportDialogComponent.html" data-type="entity-link" >ExportDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/FaDynamicIconComponent.html" data-type="entity-link" >FaDynamicIconComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/FeatureDisabledInfoComponent.html" data-type="entity-link" >FeatureDisabledInfoComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/FeaturePermissionDialogComponent.html" data-type="entity-link" >FeaturePermissionDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/FilterComponent.html" data-type="entity-link" >FilterComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/FilterOverlayComponent.html" data-type="entity-link" >FilterOverlayComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/FormComponent.html" data-type="entity-link" >FormComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/FreeTextFilterComponent.html" data-type="entity-link" >FreeTextFilterComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/GotoThirdPartySystemComponent.html" data-type="entity-link" >GotoThirdPartySystemComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/GroupedChildAttendanceComponent.html" data-type="entity-link" >GroupedChildAttendanceComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/HelpButtonComponent.html" data-type="entity-link" >HelpButtonComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/HierarchyChildCountComponent.html" data-type="entity-link" >HierarchyChildCountComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/HierarchyToolbarComponent.html" data-type="entity-link" >HierarchyToolbarComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/HierarchyTreeCellComponent.html" data-type="entity-link" >HierarchyTreeCellComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/HintBoxComponent.html" data-type="entity-link" >HintBoxComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/HorizontalScrollComponent.html" data-type="entity-link" >HorizontalScrollComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/IconButtonComponent.html" data-type="entity-link" >IconButtonComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/IconComponent.html" data-type="entity-link" >IconComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImagePopupComponent.html" data-type="entity-link" >ImagePopupComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImportAdditionalActionsComponent.html" data-type="entity-link" >ImportAdditionalActionsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImportantNotesDashboardComponent.html" data-type="entity-link" >ImportantNotesDashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImportantNotesDashboardSettingsComponent.html" data-type="entity-link" >ImportantNotesDashboardSettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImportColumnMappingComponent.html" data-type="entity-link" >ImportColumnMappingComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImportComponent.html" data-type="entity-link" >ImportComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImportConfirmSummaryComponent.html" data-type="entity-link" >ImportConfirmSummaryComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImportEntityTypeComponent.html" data-type="entity-link" >ImportEntityTypeComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImportFileComponent.html" data-type="entity-link" >ImportFileComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImportHistoryComponent.html" data-type="entity-link" >ImportHistoryComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImportMatchExistingComponent.html" data-type="entity-link" >ImportMatchExistingComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ImportReviewDataComponent.html" data-type="entity-link" >ImportReviewDataComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/InheritedValueButtonComponent.html" data-type="entity-link" >InheritedValueButtonComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/JsonAdditionalConfigComponent.html" data-type="entity-link" >JsonAdditionalConfigComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/JsonEditorComponent.html" data-type="entity-link" >JsonEditorComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/JsonEditorDialogComponent.html" data-type="entity-link" >JsonEditorDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/LanguageSelectComponent.html" data-type="entity-link" >LanguageSelectComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/LinkExternalProfileDialogComponent.html" data-type="entity-link" >LinkExternalProfileDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ListFilterComponent.html" data-type="entity-link" >ListFilterComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ListPaginatorComponent.html" data-type="entity-link" >ListPaginatorComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/LocationImportConfigComponent.html" data-type="entity-link" >LocationImportConfigComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/LoginComponent.html" data-type="entity-link" >LoginComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/MapComponent.html" data-type="entity-link" >MapComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/MapPopupComponent.html" data-type="entity-link" >MapPopupComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/MapPropertiesPopupComponent.html" data-type="entity-link" >MapPropertiesPopupComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/MarkdownPageComponent.html" data-type="entity-link" >MarkdownPageComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/MatchingEntitiesComponent.html" data-type="entity-link" >MatchingEntitiesComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/MenuItemComponent.html" data-type="entity-link" >MenuItemComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/MenuItemFormComponent.html" data-type="entity-link" >MenuItemFormComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/MenuItemListEditorComponent.html" data-type="entity-link" >MenuItemListEditorComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/MergeAccountSectionComponent.html" data-type="entity-link" >MergeAccountSectionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/MergeFieldsComponent.html" data-type="entity-link" >MergeFieldsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NavigationComponent.html" data-type="entity-link" >NavigationComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NoCommonValueHintComponent.html" data-type="entity-link" >NoCommonValueHintComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NoteDetailsComponent.html" data-type="entity-link" >NoteDetailsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NotesDashboardComponent.html" data-type="entity-link" >NotesDashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NotesDashboardSettingsComponent.html" data-type="entity-link" >NotesDashboardSettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NotesRelatedToEntityComponent.html" data-type="entity-link" >NotesRelatedToEntityComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NotFoundComponent.html" data-type="entity-link" >NotFoundComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NotificationComponent.html" data-type="entity-link" >NotificationComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NotificationItemComponent.html" data-type="entity-link" >NotificationItemComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NotificationLinkComponent.html" data-type="entity-link" >NotificationLinkComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NotificationRuleComponent.html" data-type="entity-link" >NotificationRuleComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NotificationSettingsComponent.html" data-type="entity-link" >NotificationSettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NumberValidatorSettingComponent.html" data-type="entity-link" >NumberValidatorSettingComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ObjectTableComponent.html" data-type="entity-link" >ObjectTableComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ParsedFileInputComponent.html" data-type="entity-link" >ParsedFileInputComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PatternValidatorSettingComponent.html" data-type="entity-link" >PatternValidatorSettingComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PermissionCheckboxComponent.html" data-type="entity-link" >PermissionCheckboxComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PermissionMatrixComponent.html" data-type="entity-link" >PermissionMatrixComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PillComponent.html" data-type="entity-link" >PillComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PoweredByComponent.html" data-type="entity-link" >PoweredByComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PrimaryActionComponent.html" data-type="entity-link" >PrimaryActionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ProfileComponent.html" data-type="entity-link" >ProfileComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ProgressComponent.html" data-type="entity-link" >ProgressComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ProgressDashboardComponent.html" data-type="entity-link" >ProgressDashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ProgressDashboardSettingsComponent.html" data-type="entity-link" >ProgressDashboardSettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ProgressDialogComponent.html" data-type="entity-link" >ProgressDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PublicFormComponent.html" data-type="entity-link" >PublicFormComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PublicFormFormatWarningComponent.html" data-type="entity-link" >PublicFormFormatWarningComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PublicFormPermissionWarningComponent.html" data-type="entity-link" >PublicFormPermissionWarningComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PwaInstallComponent.html" data-type="entity-link" >PwaInstallComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ReadonlyFunctionComponent.html" data-type="entity-link" >ReadonlyFunctionComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RecordDiffComponent.html" data-type="entity-link" >RecordDiffComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RecordIdDisplayComponent.html" data-type="entity-link" >RecordIdDisplayComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RelatedEntitiesComponent.html" data-type="entity-link" >RelatedEntitiesComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RelatedEntitiesWithSummaryComponent.html" data-type="entity-link" >RelatedEntitiesWithSummaryComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RelatedTimePeriodEntitiesComponent.html" data-type="entity-link" >RelatedTimePeriodEntitiesComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ReportingComponent.html" data-type="entity-link" >ReportingComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ReportRowComponent.html" data-type="entity-link" >ReportRowComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ReviewDuplicatesComponent.html" data-type="entity-link" >ReviewDuplicatesComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RolesIncompleteHintComponent.html" data-type="entity-link" >RolesIncompleteHintComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RollCallComponent.html" data-type="entity-link" >RollCallComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RollCallSetupComponent.html" data-type="entity-link" >RollCallSetupComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RollCallTabComponent.html" data-type="entity-link" >RollCallTabComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RoutedViewComponent.html" data-type="entity-link" >RoutedViewComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RowDetailsComponent.html" data-type="entity-link" >RowDetailsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RulesUsingFieldComponent.html" data-type="entity-link" >RulesUsingFieldComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SchemaEmbedArrayDialogComponent.html" data-type="entity-link" >SchemaEmbedArrayDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SchemaEmbedArrayEntryDialogComponent.html" data-type="entity-link" >SchemaEmbedArrayEntryDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SchemaEmbedArrayTableComponent.html" data-type="entity-link" >SchemaEmbedArrayTableComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SearchComponent.html" data-type="entity-link" >SearchComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SelectionConditionValidatorSettingComponent.html" data-type="entity-link" >SelectionConditionValidatorSettingComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SelectReportComponent.html" data-type="entity-link" >SelectReportComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SetupWizardButtonComponent.html" data-type="entity-link" class="deprecated-name">SetupWizardButtonComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SetupWizardComponent.html" data-type="entity-link" >SetupWizardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ShortcutDashboardComponent.html" data-type="entity-link" >ShortcutDashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ShortcutDashboardSettingsComponent.html" data-type="entity-link" >ShortcutDashboardSettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ShowFileComponent.html" data-type="entity-link" >ShowFileComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SqlCodeEditorComponent.html" data-type="entity-link" >SqlCodeEditorComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SqlV2TableComponent.html" data-type="entity-link" >SqlV2TableComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/StringFilterComponent.html" data-type="entity-link" >StringFilterComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SubmissionSuccessComponent.html" data-type="entity-link" >SubmissionSuccessComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SubscriptionInfoComponent.html" data-type="entity-link" >SubscriptionInfoComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SupportComponent.html" data-type="entity-link" >SupportComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SyncStatusComponent.html" data-type="entity-link" >SyncStatusComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SystemInitAssistantComponent.html" data-type="entity-link" >SystemInitAssistantComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/TemplateExportSelectionDialogComponent.html" data-type="entity-link" >TemplateExportSelectionDialogComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/TemplateTooltipComponent.html" data-type="entity-link" >TemplateTooltipComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/TodosDashboardComponent.html" data-type="entity-link" >TodosDashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/TodosDashboardSettingsComponent.html" data-type="entity-link" >TodosDashboardSettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/TodosRelatedToEntityComponent.html" data-type="entity-link" >TodosRelatedToEntityComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/TranslatableTextInputComponent.html" data-type="entity-link" >TranslatableTextInputComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UiComponent.html" data-type="entity-link" >UiComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserDetailsComponent.html" data-type="entity-link" >UserDetailsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserLanguageSettingsComponent.html" data-type="entity-link" >UserLanguageSettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserListComponent.html" data-type="entity-link" >UserListComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserProfileSetupComponent.html" data-type="entity-link" >UserProfileSetupComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ViewActionsComponent.html" data-type="entity-link" >ViewActionsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ViewDistanceComponent.html" data-type="entity-link" >ViewDistanceComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ViewFileComponent.html" data-type="entity-link" >ViewFileComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ViewLocationComponent.html" data-type="entity-link" >ViewLocationComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ViewTitleComponent.html" data-type="entity-link" >ViewTitleComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/WarningNotOptimizedForSmallScreenComponent.html" data-type="entity-link" >WarningNotOptimizedForSmallScreenComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/WidgetComponentSelectComponent.html" data-type="entity-link" >WidgetComponentSelectComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/WidgetContentComponent.html" data-type="entity-link" >WidgetContentComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/WithinParentValidatorSettingComponent.html" data-type="entity-link" >WithinParentValidatorSettingComponent</a>
                            </li>
                        </ul>
                    </li>
                        <li class="chapter">
                            <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#directives-links"' :
                                'data-bs-target="#xs-directives-links"' }>
                                <span class="icon ion-md-code-working"></span>
                                <span>Directives</span>
                                <span class="icon ion-ios-arrow-down"></span>
                            </div>
                            <ul class="links collapse " ${ isNormalMode ? 'id="directives-links"' : 'id="xs-directives-links"' }>
                                <li class="link">
                                    <a href="directives/AbstractEntityDetailsComponent.html" data-type="entity-link" >AbstractEntityDetailsComponent</a>
                                </li>
                                <li class="link">
                                    <a href="directives/AdminTabTemplateDirective.html" data-type="entity-link" >AdminTabTemplateDirective</a>
                                </li>
                                <li class="link">
                                    <a href="directives/BorderHighlightDirective.html" data-type="entity-link" >BorderHighlightDirective</a>
                                </li>
                                <li class="link">
                                    <a href="directives/ConfigurableEnumDirective.html" data-type="entity-link" >ConfigurableEnumDirective</a>
                                </li>
                                <li class="link">
                                    <a href="directives/CustomFormControlDirective.html" data-type="entity-link" >CustomFormControlDirective</a>
                                </li>
                                <li class="link">
                                    <a href="directives/DisableEntityOperationDirective.html" data-type="entity-link" >DisableEntityOperationDirective</a>
                                </li>
                                <li class="link">
                                    <a href="directives/DynamicComponentDirective.html" data-type="entity-link" >DynamicComponentDirective</a>
                                </li>
                                <li class="link">
                                    <a href="directives/KeepPanelOpenOnSelectDirective.html" data-type="entity-link" >KeepPanelOpenOnSelectDirective</a>
                                </li>
                                <li class="link">
                                    <a href="directives/TemplateTooltipDirective.html" data-type="entity-link" >TemplateTooltipDirective</a>
                                </li>
                                <li class="link">
                                    <a href="directives/ViewDirective.html" data-type="entity-link" >ViewDirective</a>
                                </li>
                            </ul>
                        </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#classes-links"' :
                            'data-bs-target="#xs-classes-links"' }>
                            <span class="icon ion-ios-paper"></span>
                            <span>Classes</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="classes-links"' : 'id="xs-classes-links"' }>
                            <li class="link">
                                <a href="classes/AbstractViewComponent.html" data-type="entity-link" >AbstractViewComponent</a>
                            </li>
                            <li class="link">
                                <a href="classes/ActivityAttendance.html" data-type="entity-link" >ActivityAttendance</a>
                            </li>
                            <li class="link">
                                <a href="classes/AffectedEntitiesCalculation.html" data-type="entity-link" >AffectedEntitiesCalculation</a>
                            </li>
                            <li class="link">
                                <a href="classes/AgeLimitValidator.html" data-type="entity-link" >AgeLimitValidator</a>
                            </li>
                            <li class="link">
                                <a href="classes/AttendanceItem.html" data-type="entity-link" >AttendanceItem</a>
                            </li>
                            <li class="link">
                                <a href="classes/AuditRecord.html" data-type="entity-link" >AuditRecord</a>
                            </li>
                            <li class="link">
                                <a href="classes/BooleanFilter.html" data-type="entity-link" >BooleanFilter&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/CascadingActionResult.html" data-type="entity-link" >CascadingActionResult</a>
                            </li>
                            <li class="link">
                                <a href="classes/Changelog.html" data-type="entity-link" >Changelog</a>
                            </li>
                            <li class="link">
                                <a href="classes/ChangeSet.html" data-type="entity-link" >ChangeSet</a>
                            </li>
                            <li class="link">
                                <a href="classes/ChildSchoolRelation.html" data-type="entity-link" >ChildSchoolRelation</a>
                            </li>
                            <li class="link">
                                <a href="classes/ComponentRegistry.html" data-type="entity-link" >ComponentRegistry</a>
                            </li>
                            <li class="link">
                                <a href="classes/Config.html" data-type="entity-link" >Config&lt;T &#x3D; any&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/ConfigurableEnum.html" data-type="entity-link" >ConfigurableEnum</a>
                            </li>
                            <li class="link">
                                <a href="classes/ConfigurableEnumFilter.html" data-type="entity-link" >ConfigurableEnumFilter&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/ConnectivityError.html" data-type="entity-link" >ConnectivityError</a>
                            </li>
                            <li class="link">
                                <a href="classes/CurrentRecordContext.html" data-type="entity-link" >CurrentRecordContext</a>
                            </li>
                            <li class="link">
                                <a href="classes/CustomFaker.html" data-type="entity-link" >CustomFaker</a>
                            </li>
                            <li class="link">
                                <a href="classes/Database.html" data-type="entity-link" >Database</a>
                            </li>
                            <li class="link">
                                <a href="classes/DatabaseException.html" data-type="entity-link" >DatabaseException</a>
                            </li>
                            <li class="link">
                                <a href="classes/DateFilter.html" data-type="entity-link" >DateFilter&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/DateLimitValidator.html" data-type="entity-link" >DateLimitValidator</a>
                            </li>
                            <li class="link">
                                <a href="classes/DateWithAge.html" data-type="entity-link" >DateWithAge</a>
                            </li>
                            <li class="link">
                                <a href="classes/DefaultDatatype.html" data-type="entity-link" >DefaultDatatype&lt;EntityType &#x3D; any, DBType &#x3D; any&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/DefaultValueStrategy.html" data-type="entity-link" >DefaultValueStrategy</a>
                            </li>
                            <li class="link">
                                <a href="classes/DemoChildConfig.html" data-type="entity-link" >DemoChildConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/DemoDataServiceConfig.html" data-type="entity-link" >DemoDataServiceConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/DemoEducationMaterialConfig.html" data-type="entity-link" >DemoEducationMaterialConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/DemoEventsConfig.html" data-type="entity-link" >DemoEventsConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/DemoHistoricalDataConfig.html" data-type="entity-link" >DemoHistoricalDataConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/DemoNoteConfig.html" data-type="entity-link" >DemoNoteConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/DemoSchoolConfig.html" data-type="entity-link" >DemoSchoolConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/DemoTodoConfig.html" data-type="entity-link" >DemoTodoConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/DiscreteDatatype.html" data-type="entity-link" >DiscreteDatatype&lt;EntityType, DBType&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/DuplicateEnumOptionException.html" data-type="entity-link" >DuplicateEnumOptionException</a>
                            </li>
                            <li class="link">
                                <a href="classes/DuplicateIndex.html" data-type="entity-link" >DuplicateIndex</a>
                            </li>
                            <li class="link">
                                <a href="classes/EmailTemplate.html" data-type="entity-link" >EmailTemplate</a>
                            </li>
                            <li class="link">
                                <a href="classes/EmbeddedEntity.html" data-type="entity-link" >EmbeddedEntity</a>
                            </li>
                            <li class="link">
                                <a href="classes/EntitiesTableDataSource.html" data-type="entity-link" >EntitiesTableDataSource&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/Entity.html" data-type="entity-link" >Entity</a>
                            </li>
                            <li class="link">
                                <a href="classes/EntityDeletionAbortedError.html" data-type="entity-link" >EntityDeletionAbortedError</a>
                            </li>
                            <li class="link">
                                <a href="classes/EntityFieldImportContext.html" data-type="entity-link" >EntityFieldImportContext</a>
                            </li>
                            <li class="link">
                                <a href="classes/EntityFilter.html" data-type="entity-link" >EntityFilter&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/EntityFormCancelledEvent.html" data-type="entity-link" >EntityFormCancelledEvent</a>
                            </li>
                            <li class="link">
                                <a href="classes/EntityFormSavedEvent.html" data-type="entity-link" >EntityFormSavedEvent</a>
                            </li>
                            <li class="link">
                                <a href="classes/EntityPermissionError.html" data-type="entity-link" >EntityPermissionError</a>
                            </li>
                            <li class="link">
                                <a href="classes/EntityRegistry.html" data-type="entity-link" >EntityRegistry</a>
                            </li>
                            <li class="link">
                                <a href="classes/EntitySaveError.html" data-type="entity-link" >EntitySaveError</a>
                            </li>
                            <li class="link">
                                <a href="classes/EventWithAttendance.html" data-type="entity-link" >EventWithAttendance</a>
                            </li>
                            <li class="link">
                                <a href="classes/ExistingDbs.html" data-type="entity-link" >ExistingDbs</a>
                            </li>
                            <li class="link">
                                <a href="classes/ExternalLinkConfig.html" data-type="entity-link" >ExternalLinkConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/FieldValidator.html" data-type="entity-link" >FieldValidator&lt;Config &#x3D; unknown&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/Filter.html" data-type="entity-link" >Filter&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/HierarchyDataSource.html" data-type="entity-link" >HierarchyDataSource&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/ImportMetadata.html" data-type="entity-link" >ImportMetadata</a>
                            </li>
                            <li class="link">
                                <a href="classes/ImportProcessingContext.html" data-type="entity-link" >ImportProcessingContext</a>
                            </li>
                            <li class="link">
                                <a href="classes/InMemoryDataSource.html" data-type="entity-link" >InMemoryDataSource&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/InvalidEnumOptionException.html" data-type="entity-link" >InvalidEnumOptionException</a>
                            </li>
                            <li class="link">
                                <a href="classes/InvalidFormFieldError.html" data-type="entity-link" >InvalidFormFieldError</a>
                            </li>
                            <li class="link">
                                <a href="classes/KeycloakUserDto.html" data-type="entity-link" >KeycloakUserDto</a>
                            </li>
                            <li class="link">
                                <a href="classes/LatestEntityLoader.html" data-type="entity-link" >LatestEntityLoader&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/LocalStorageError.html" data-type="entity-link" >LocalStorageError</a>
                            </li>
                            <li class="link">
                                <a href="classes/LoggedError.html" data-type="entity-link" >LoggedError</a>
                            </li>
                            <li class="link">
                                <a href="classes/LoggingService.html" data-type="entity-link" >LoggingService</a>
                            </li>
                            <li class="link">
                                <a href="classes/MarkdownContent.html" data-type="entity-link" >MarkdownContent</a>
                            </li>
                            <li class="link">
                                <a href="classes/MarkedRendererCustom.html" data-type="entity-link" >MarkedRendererCustom</a>
                            </li>
                            <li class="link">
                                <a href="classes/MemoryPouchDatabase.html" data-type="entity-link" >MemoryPouchDatabase</a>
                            </li>
                            <li class="link">
                                <a href="classes/MenuItemForAdminUiNew.html" data-type="entity-link" >MenuItemForAdminUiNew</a>
                            </li>
                            <li class="link">
                                <a href="classes/MissingDatabaseIndexError.html" data-type="entity-link" >MissingDatabaseIndexError</a>
                            </li>
                            <li class="link">
                                <a href="classes/MockDestroyRef.html" data-type="entity-link" >MockDestroyRef</a>
                            </li>
                            <li class="link">
                                <a href="classes/MockEntityMapperService.html" data-type="entity-link" >MockEntityMapperService</a>
                            </li>
                            <li class="link">
                                <a href="classes/NamedError.html" data-type="entity-link" >NamedError</a>
                            </li>
                            <li class="link">
                                <a href="classes/NotAvailableOfflineError.html" data-type="entity-link" >NotAvailableOfflineError</a>
                            </li>
                            <li class="link">
                                <a href="classes/Note.html" data-type="entity-link" >Note</a>
                            </li>
                            <li class="link">
                                <a href="classes/NotificationConfig.html" data-type="entity-link" >NotificationConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/NotificationEvent.html" data-type="entity-link" >NotificationEvent</a>
                            </li>
                            <li class="link">
                                <a href="classes/NotificationRule.html" data-type="entity-link" >NotificationRule</a>
                            </li>
                            <li class="link">
                                <a href="classes/NotPermittedError.html" data-type="entity-link" >NotPermittedError</a>
                            </li>
                            <li class="link">
                                <a href="classes/NumberLimitValidator.html" data-type="entity-link" >NumberLimitValidator</a>
                            </li>
                            <li class="link">
                                <a href="classes/ObservableQueue.html" data-type="entity-link" >ObservableQueue</a>
                            </li>
                            <li class="link">
                                <a href="classes/PaginatedDataSource.html" data-type="entity-link" >PaginatedDataSource&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/PartialBulkWriteError.html" data-type="entity-link" >PartialBulkWriteError</a>
                            </li>
                            <li class="link">
                                <a href="classes/PartialImportError.html" data-type="entity-link" >PartialImportError</a>
                            </li>
                            <li class="link">
                                <a href="classes/PartiallySavedUpdatesError.html" data-type="entity-link" >PartiallySavedUpdatesError</a>
                            </li>
                            <li class="link">
                                <a href="classes/PouchDatabase.html" data-type="entity-link" >PouchDatabase</a>
                            </li>
                            <li class="link">
                                <a href="classes/ProgressDashboardConfig.html" data-type="entity-link" >ProgressDashboardConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/PublicFormConfig.html" data-type="entity-link" >PublicFormConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/QueryDataSource.html" data-type="entity-link" >QueryDataSource&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/Registry.html" data-type="entity-link" >Registry&lt;T&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/RegistryDuplicateError.html" data-type="entity-link" >RegistryDuplicateError</a>
                            </li>
                            <li class="link">
                                <a href="classes/RegistryLookupError.html" data-type="entity-link" >RegistryLookupError</a>
                            </li>
                            <li class="link">
                                <a href="classes/RemoteLoginNotAvailableError.html" data-type="entity-link" >RemoteLoginNotAvailableError</a>
                            </li>
                            <li class="link">
                                <a href="classes/RemotePouchDatabase.html" data-type="entity-link" >RemotePouchDatabase</a>
                            </li>
                            <li class="link">
                                <a href="classes/ReportCalculationError.html" data-type="entity-link" >ReportCalculationError</a>
                            </li>
                            <li class="link">
                                <a href="classes/ReportConfig.html" data-type="entity-link" >ReportConfig</a>
                            </li>
                            <li class="link">
                                <a href="classes/SchemaEmbedArrayEntryConflictError.html" data-type="entity-link" >SchemaEmbedArrayEntryConflictError</a>
                            </li>
                            <li class="link">
                                <a href="classes/SelectableFilter.html" data-type="entity-link" >SelectableFilter&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/ServerError.html" data-type="entity-link" >ServerError</a>
                            </li>
                            <li class="link">
                                <a href="classes/SessionExpiredError.html" data-type="entity-link" >SessionExpiredError</a>
                            </li>
                            <li class="link">
                                <a href="classes/SiteSettings.html" data-type="entity-link" >SiteSettings</a>
                            </li>
                            <li class="link">
                                <a href="classes/Skill.html" data-type="entity-link" >Skill</a>
                            </li>
                            <li class="link">
                                <a href="classes/SqsSchema.html" data-type="entity-link" >SqsSchema</a>
                            </li>
                            <li class="link">
                                <a href="classes/StringFilter.html" data-type="entity-link" >StringFilter&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/SyncedPouchDatabase.html" data-type="entity-link" >SyncedPouchDatabase</a>
                            </li>
                            <li class="link">
                                <a href="classes/SyncFailedError.html" data-type="entity-link" >SyncFailedError</a>
                            </li>
                            <li class="link">
                                <a href="classes/SyncStalledError.html" data-type="entity-link" >SyncStalledError</a>
                            </li>
                            <li class="link">
                                <a href="classes/TemplateExport.html" data-type="entity-link" >TemplateExport</a>
                            </li>
                            <li class="link">
                                <a href="classes/TestEntity.html" data-type="entity-link" >TestEntity</a>
                            </li>
                            <li class="link">
                                <a href="classes/TestEventEntity.html" data-type="entity-link" >TestEventEntity</a>
                            </li>
                            <li class="link">
                                <a href="classes/TimeInterval.html" data-type="entity-link" >TimeInterval</a>
                            </li>
                            <li class="link">
                                <a href="classes/TimeIntervalDatatype.html" data-type="entity-link" >TimeIntervalDatatype</a>
                            </li>
                            <li class="link">
                                <a href="classes/TimePeriod.html" data-type="entity-link" >TimePeriod</a>
                            </li>
                            <li class="link">
                                <a href="classes/Todo.html" data-type="entity-link" >Todo</a>
                            </li>
                            <li class="link">
                                <a href="classes/TranslatableTextFilter.html" data-type="entity-link" >TranslatableTextFilter&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="classes/TypedError.html" data-type="entity-link" >TypedError</a>
                            </li>
                            <li class="link">
                                <a href="classes/UnknownTotalPaginatorIntl.html" data-type="entity-link" >UnknownTotalPaginatorIntl</a>
                            </li>
                            <li class="link">
                                <a href="classes/UpdateMetadata.html" data-type="entity-link" >UpdateMetadata</a>
                            </li>
                            <li class="link">
                                <a href="classes/UserAdminApiError.html" data-type="entity-link" >UserAdminApiError</a>
                            </li>
                            <li class="link">
                                <a href="classes/UserAdminService.html" data-type="entity-link" >UserAdminService</a>
                            </li>
                            <li class="link">
                                <a href="classes/UserSettings.html" data-type="entity-link" >UserSettings</a>
                            </li>
                            <li class="link">
                                <a href="classes/ViewComponentContext.html" data-type="entity-link" >ViewComponentContext</a>
                            </li>
                            <li class="link">
                                <a href="classes/WriteConflictError.html" data-type="entity-link" >WriteConflictError</a>
                            </li>
                        </ul>
                    </li>
                        <li class="chapter">
                            <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#injectables-links"' :
                                'data-bs-target="#xs-injectables-links"' }>
                                <span class="icon ion-md-arrow-round-down"></span>
                                <span>Injectables</span>
                                <span class="icon ion-ios-arrow-down"></span>
                            </div>
                            <ul class="links collapse " ${ isNormalMode ? 'id="injectables-links"' : 'id="xs-injectables-links"' }>
                                <li class="link">
                                    <a href="injectables/AdminEntitySectionsService.html" data-type="entity-link" >AdminEntitySectionsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AdminEntityService.html" data-type="entity-link" >AdminEntityService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AdminOverviewService.html" data-type="entity-link" >AdminOverviewService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AdminSectionStateService.html" data-type="entity-link" >AdminSectionStateService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AlertService.html" data-type="entity-link" >AlertService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ApiClientService.html" data-type="entity-link" >ApiClientService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AssistantService.html" data-type="entity-link" >AssistantService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AttendanceExportService.html" data-type="entity-link" >AttendanceExportService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AttendanceService.html" data-type="entity-link" >AttendanceService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AuditReferenceLoaderService.html" data-type="entity-link" >AuditReferenceLoaderService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AutomatedFieldUpdateConfigService.html" data-type="entity-link" >AutomatedFieldUpdateConfigService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/AutoResolutionService.html" data-type="entity-link" >AutoResolutionService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/BackupService.html" data-type="entity-link" >BackupService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/BirthdayDashboardIndexService.html" data-type="entity-link" >BirthdayDashboardIndexService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/BulkMergeService.html" data-type="entity-link" >BulkMergeService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/BulkOperationStateService.html" data-type="entity-link" >BulkOperationStateService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/CascadingEntityAction.html" data-type="entity-link" >CascadingEntityAction</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ChangeHistoryService.html" data-type="entity-link" >ChangeHistoryService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ChildrenService.html" data-type="entity-link" >ChildrenService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ComingSoonDialogService.html" data-type="entity-link" >ComingSoonDialogService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ConfigurableEnumCleanupService.html" data-type="entity-link" >ConfigurableEnumCleanupService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ConfigValidationService.html" data-type="entity-link" >ConfigValidationService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ConfirmationDialogService.html" data-type="entity-link" >ConfirmationDialogService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DashboardWidgetRegistryService.html" data-type="entity-link" >DashboardWidgetRegistryService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DataAggregationService.html" data-type="entity-link" >DataAggregationService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DatabaseFactoryService.html" data-type="entity-link" >DatabaseFactoryService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DatabaseIndexingService.html" data-type="entity-link" >DatabaseIndexingService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DataSourceRegistry.html" data-type="entity-link" >DataSourceRegistry</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DataTransformationService.html" data-type="entity-link" >DataTransformationService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DefaultConfigMigrationRegistryService.html" data-type="entity-link" >DefaultConfigMigrationRegistryService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DefaultValueService.html" data-type="entity-link" >DefaultValueService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoActionGeneratorService.html" data-type="entity-link" >DemoActionGeneratorService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoActivityEventsGeneratorService.html" data-type="entity-link" >DemoActivityEventsGeneratorService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoActivityGeneratorService.html" data-type="entity-link" >DemoActivityGeneratorService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoAserGeneratorService.html" data-type="entity-link" >DemoAserGeneratorService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoChildGenerator.html" data-type="entity-link" >DemoChildGenerator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoChildSchoolRelationGenerator.html" data-type="entity-link" >DemoChildSchoolRelationGenerator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoDataGenerator.html" data-type="entity-link" >DemoDataGenerator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoEducationalMaterialGeneratorService.html" data-type="entity-link" >DemoEducationalMaterialGeneratorService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoHealthCheckGeneratorService.html" data-type="entity-link" >DemoHealthCheckGeneratorService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoHistoricalDataGenerator.html" data-type="entity-link" >DemoHistoricalDataGenerator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoNoteGeneratorService.html" data-type="entity-link" >DemoNoteGeneratorService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoSchoolGenerator.html" data-type="entity-link" >DemoSchoolGenerator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoTodoGeneratorService.html" data-type="entity-link" >DemoTodoGeneratorService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DemoUserGeneratorService.html" data-type="entity-link" >DemoUserGeneratorService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DisplayConditionDialogService.html" data-type="entity-link" >DisplayConditionDialogService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DownloadService.html" data-type="entity-link" >DownloadService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DuplicateDetectionService.html" data-type="entity-link" >DuplicateDetectionService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DuplicateRecordService.html" data-type="entity-link" >DuplicateRecordService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DynamicPlaceholderValueService.html" data-type="entity-link" >DynamicPlaceholderValueService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/DynamicValidatorsService.html" data-type="entity-link" >DynamicValidatorsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EmailClientService.html" data-type="entity-link" >EmailClientService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntitiesTableSelectionStore.html" data-type="entity-link" >EntitiesTableSelectionStore</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntitiesTableSortStore.html" data-type="entity-link" >EntitiesTableSortStore</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntityActionsMenuService.html" data-type="entity-link" >EntityActionsMenuService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntityAnonymizeService.html" data-type="entity-link" >EntityAnonymizeService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntityConfigReadyService.html" data-type="entity-link" >EntityConfigReadyService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntityConfigService.html" data-type="entity-link" >EntityConfigService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntityDeleteService.html" data-type="entity-link" >EntityDeleteService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntityEditService.html" data-type="entity-link" >EntityEditService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntityFormService.html" data-type="entity-link" >EntityFormService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntityMapperService.html" data-type="entity-link" >EntityMapperService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntityRelationResolverService.html" data-type="entity-link" >EntityRelationResolverService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntityRelationsService.html" data-type="entity-link" >EntityRelationsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EntitySpecialLoaderService.html" data-type="entity-link" >EntitySpecialLoaderService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/EscoApiService.html" data-type="entity-link" >EscoApiService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ExportColumnsService.html" data-type="entity-link" >ExportColumnsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ExternalLinksService.html" data-type="entity-link" >ExternalLinksService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ExternalProfileDatatype.html" data-type="entity-link" >ExternalProfileDatatype</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/FeaturePermissionService.html" data-type="entity-link" >FeaturePermissionService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/FileService.html" data-type="entity-link" >FileService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/FilterGeneratorService.html" data-type="entity-link" >FilterGeneratorService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/FilterService.html" data-type="entity-link" >FilterService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/FirebaseMessagingService.html" data-type="entity-link" >FirebaseMessagingService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/FirebaseMessagingServiceWorker.html" data-type="entity-link" >FirebaseMessagingServiceWorker</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/FormDialogService.html" data-type="entity-link" >FormDialogService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/GeoService.html" data-type="entity-link" >GeoService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/GpsService.html" data-type="entity-link" >GpsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/GroupParticipantResolverService.html" data-type="entity-link" class="deprecated-name">GroupParticipantResolverService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ImportAdditionalService.html" data-type="entity-link" >ImportAdditionalService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ImportantNotesIndexService.html" data-type="entity-link" >ImportantNotesIndexService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ImportColumnMappingService.html" data-type="entity-link" >ImportColumnMappingService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ImportConfigDialogService.html" data-type="entity-link" >ImportConfigDialogService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ImportExistingService.html" data-type="entity-link" >ImportExistingService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ImportService.html" data-type="entity-link" >ImportService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/IndexeddbMigrationService.html" data-type="entity-link" >IndexeddbMigrationService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/InheritedValueService.html" data-type="entity-link" >InheritedValueService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/JsonEditorService.html" data-type="entity-link" >JsonEditorService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/LanguageService.html" data-type="entity-link" >LanguageService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/LatestChangesDialogService.html" data-type="entity-link" >LatestChangesDialogService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/LatestChangesService.html" data-type="entity-link" >LatestChangesService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/LocalAuthService.html" data-type="entity-link" >LocalAuthService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/LocalDeviceResetService.html" data-type="entity-link" >LocalDeviceResetService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/MaxAgeValidator.html" data-type="entity-link" >MaxAgeValidator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/MaxDateValidator.html" data-type="entity-link" >MaxDateValidator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/MaxValidator.html" data-type="entity-link" >MaxValidator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/MenuService.html" data-type="entity-link" >MenuService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/MinAgeValidator.html" data-type="entity-link" >MinAgeValidator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/MinDateValidator.html" data-type="entity-link" >MinDateValidator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/MinValidator.html" data-type="entity-link" >MinValidator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/MultiTabDetectionService.html" data-type="entity-link" >MultiTabDetectionService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/NotesService.html" data-type="entity-link" >NotesService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PatternValidator.html" data-type="entity-link" >PatternValidator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PermissionConditionValidatorsService.html" data-type="entity-link" >PermissionConditionValidatorsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PermissionEnforcerService.html" data-type="entity-link" >PermissionEnforcerService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PermissionsConfigService.html" data-type="entity-link" >PermissionsConfigService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PouchdbCorruptionRecoveryService.html" data-type="entity-link" >PouchdbCorruptionRecoveryService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PreviousPageService.html" data-type="entity-link" >PreviousPageService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PrimaryActionService.html" data-type="entity-link" >PrimaryActionService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PublicFormLinkingService.html" data-type="entity-link" >PublicFormLinkingService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PublicFormPermissionService.html" data-type="entity-link" >PublicFormPermissionService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PublicFormsService.html" data-type="entity-link" >PublicFormsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PwaInstallService.html" data-type="entity-link" >PwaInstallService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/QueryService.html" data-type="entity-link" >QueryService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/RangePreviewStrategy.html" data-type="entity-link" >RangePreviewStrategy</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ReadonlyAfterSetValidator.html" data-type="entity-link" >ReadonlyAfterSetValidator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/RequiredValidator.html" data-type="entity-link" >RequiredValidator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/RolePermissionsService.html" data-type="entity-link" >RolePermissionsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/RoutePermissionsService.html" data-type="entity-link" >RoutePermissionsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/RouterService.html" data-type="entity-link" >RouterService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ScreenWidthObserver.html" data-type="entity-link" >ScreenWidthObserver</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/SearchService.html" data-type="entity-link" >SearchService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/SelectionConditionValidator.html" data-type="entity-link" >SelectionConditionValidator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/SetupService.html" data-type="entity-link" >SetupService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/SetupWizardService.html" data-type="entity-link" >SetupWizardService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/SiteSettingsService.html" data-type="entity-link" >SiteSettingsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/SkillApiService.html" data-type="entity-link" >SkillApiService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/SqlReportService.html" data-type="entity-link" >SqlReportService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/SystemResetService.html" data-type="entity-link" >SystemResetService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/TemplateExportApiService.html" data-type="entity-link" >TemplateExportApiService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/TemplateExportContextService.html" data-type="entity-link" >TemplateExportContextService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/TemplateExportRelatedRecordsService.html" data-type="entity-link" >TemplateExportRelatedRecordsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/TemplateExportService.html" data-type="entity-link" >TemplateExportService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ThirdPartyAuthenticationService.html" data-type="entity-link" >ThirdPartyAuthenticationService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/TodoService.html" data-type="entity-link" >TodoService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/UniqueIdValidator.html" data-type="entity-link" >UniqueIdValidator</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/UnsavedChangesService.html" data-type="entity-link" >UnsavedChangesService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/UpdateManagerService.html" data-type="entity-link" >UpdateManagerService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/UrlStateService.html" data-type="entity-link" >UrlStateService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/UserAccountActionGuardService.html" data-type="entity-link" >UserAccountActionGuardService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/UserSettingsService.html" data-type="entity-link" >UserSettingsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/WithinParentValidator.html" data-type="entity-link" >WithinParentValidator</a>
                                </li>
                            </ul>
                        </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#interceptors-links"' :
                            'data-bs-target="#xs-interceptors-links"' }>
                            <span class="icon ion-ios-swap"></span>
                            <span>Interceptors</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="interceptors-links"' : 'id="xs-interceptors-links"' }>
                            <li class="link">
                                <a href="interceptors/AcceptLanguageInterceptor.html" data-type="entity-link" >AcceptLanguageInterceptor</a>
                            </li>
                        </ul>
                    </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#guards-links"' :
                            'data-bs-target="#xs-guards-links"' }>
                            <span class="icon ion-ios-lock"></span>
                            <span>Guards</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="guards-links"' : 'id="xs-guards-links"' }>
                            <li class="link">
                                <a href="guards/AbstractPermissionGuard.html" data-type="entity-link" >AbstractPermissionGuard</a>
                            </li>
                            <li class="link">
                                <a href="guards/AuthGuard.html" data-type="entity-link" >AuthGuard</a>
                            </li>
                            <li class="link">
                                <a href="guards/EntityPermissionGuard.html" data-type="entity-link" >EntityPermissionGuard</a>
                            </li>
                        </ul>
                    </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#interfaces-links"' :
                            'data-bs-target="#xs-interfaces-links"' }>
                            <span class="icon ion-md-information-circle-outline"></span>
                            <span>Interfaces</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? ' id="interfaces-links"' : 'id="xs-interfaces-links"' }>
                            <li class="link">
                                <a href="interfaces/AccountMergeDecision.html" data-type="entity-link" >AccountMergeDecision</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ActionGroup.html" data-type="entity-link" >ActionGroup</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ActivityEntity.html" data-type="entity-link" >ActivityEntity</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AdditionalConfigInputs.html" data-type="entity-link" >AdditionalConfigInputs&lt;T &#x3D; unknown&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AdditionalImportBaseAction.html" data-type="entity-link" >AdditionalImportBaseAction</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AdditionalIndirectLinkAction.html" data-type="entity-link" >AdditionalIndirectLinkAction</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AdditonalDirectLinkAction.html" data-type="entity-link" >AdditonalDirectLinkAction</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AdminDefaultValueContext.html" data-type="entity-link" >AdminDefaultValueContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AdminEntityFieldData.html" data-type="entity-link" >AdminEntityFieldData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AdminEntitySection.html" data-type="entity-link" >AdminEntitySection</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AdminRelatedEntityDetailsData.html" data-type="entity-link" >AdminRelatedEntityDetailsData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AdminRelatedEntityDetailsResult.html" data-type="entity-link" >AdminRelatedEntityDetailsResult</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AdminTabTemplateContext.html" data-type="entity-link" >AdminTabTemplateContext&lt;T&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AdminWidgetDialogData.html" data-type="entity-link" >AdminWidgetDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AffectedEntitiesContext.html" data-type="entity-link" >AffectedEntitiesContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AffectedEntity.html" data-type="entity-link" >AffectedEntity</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AffectedRule.html" data-type="entity-link" >AffectedRule</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AgeRange.html" data-type="entity-link" >AgeRange</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Aggregation.html" data-type="entity-link" >Aggregation</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AggregationReport.html" data-type="entity-link" >AggregationReport</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AlertConfig.html" data-type="entity-link" >AlertConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ApiClient.html" data-type="entity-link" >ApiClient</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ApiClientCredentials.html" data-type="entity-link" >ApiClientCredentials</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ApiClientCredentialsDialogData.html" data-type="entity-link" >ApiClientCredentialsDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ApiClientScope.html" data-type="entity-link" >ApiClientScope</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ApiConnectionDetails.html" data-type="entity-link" >ApiConnectionDetails</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AttendanceAdditional.html" data-type="entity-link" >AttendanceAdditional</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AttendanceFeatureConfig.html" data-type="entity-link" >AttendanceFeatureConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AttendanceInfo.html" data-type="entity-link" >AttendanceInfo</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AttendanceReport.html" data-type="entity-link" >AttendanceReport</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AttendanceStats.html" data-type="entity-link" >AttendanceStats</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AttendanceStatusType.html" data-type="entity-link" >AttendanceStatusType</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AttendanceWeekDashboardSettingsConfig.html" data-type="entity-link" >AttendanceWeekDashboardSettingsConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AttendanceWeekRow.html" data-type="entity-link" >AttendanceWeekRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AuditFeatureStatus.html" data-type="entity-link" >AuditFeatureStatus</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AuditUser.html" data-type="entity-link" >AuditUser</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/AutomatedFieldMappingDialogData.html" data-type="entity-link" >AutomatedFieldMappingDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BackgroundProcessState.html" data-type="entity-link" >BackgroundProcessState</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BaseConfig.html" data-type="entity-link" >BaseConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BasicFilterConfig.html" data-type="entity-link" >BasicFilterConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BeforeInstallPromptEvent.html" data-type="entity-link" >BeforeInstallPromptEvent</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BirthdayDashboardConfig.html" data-type="entity-link" >BirthdayDashboardConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BirthdayDashboardSettingsConfig.html" data-type="entity-link" >BirthdayDashboardSettingsConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BooleanFilterConfig.html" data-type="entity-link" >BooleanFilterConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BuildExportColumnsOptions.html" data-type="entity-link" >BuildExportColumnsOptions</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BuildExportColumnsResult.html" data-type="entity-link" >BuildExportColumnsResult</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BulkEditAction.html" data-type="entity-link" >BulkEditAction</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/BulkWriteLimits.html" data-type="entity-link" >BulkWriteLimits</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CalculateReportOptions.html" data-type="entity-link" >CalculateReportOptions</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CellConfigs.html" data-type="entity-link" >CellConfigs</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CellState.html" data-type="entity-link" >CellState</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ChangedRecord.html" data-type="entity-link" >ChangedRecord</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ChangeEvent.html" data-type="entity-link" >ChangeEvent</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ChangeHistoryDialogData.html" data-type="entity-link" >ChangeHistoryDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ColorMapping.html" data-type="entity-link" >ColorMapping</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ColumnGroupsConfig.html" data-type="entity-link" >ColumnGroupsConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ColumnImportInput.html" data-type="entity-link" >ColumnImportInput</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ColumnMapping.html" data-type="entity-link" >ColumnMapping</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CommonValue.html" data-type="entity-link" >CommonValue</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CommonValueOfParents.html" data-type="entity-link" >CommonValueOfParents</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConditionEditorDialogData.html" data-type="entity-link" >ConditionEditorDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConfigCleanupAnalysis.html" data-type="entity-link" >ConfigCleanupAnalysis</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConfigProblem.html" data-type="entity-link" >ConfigProblem</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConfigurableEnumFilterConfig.html" data-type="entity-link" >ConfigurableEnumFilterConfig&lt;T&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConfigurableEnumUsage.html" data-type="entity-link" >ConfigurableEnumUsage</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConfigurableEnumUsageSummary.html" data-type="entity-link" >ConfigurableEnumUsageSummary</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConfigurableEnumValue.html" data-type="entity-link" >ConfigurableEnumValue</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConfigureTranslationsDialogData.html" data-type="entity-link" >ConfigureTranslationsDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConfigureTranslationsResult.html" data-type="entity-link" >ConfigureTranslationsResult</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConfigValidationContext.html" data-type="entity-link" >ConfigValidationContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConfirmationDialogButton.html" data-type="entity-link" >ConfirmationDialogButton</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConfirmationDialogConfig.html" data-type="entity-link" >ConfirmationDialogConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ConflictResolutionStrategy.html" data-type="entity-link" >ConflictResolutionStrategy</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Coordinates.html" data-type="entity-link" >Coordinates</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CreateOptionConfig.html" data-type="entity-link" >CreateOptionConfig&lt;O&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CreateOptionMarker.html" data-type="entity-link" >CreateOptionMarker&lt;O&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CrudActionColumn.html" data-type="entity-link" >CrudActionColumn</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DashboardConfig.html" data-type="entity-link" >DashboardConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DashboardWidgetDefinition.html" data-type="entity-link" >DashboardWidgetDefinition</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DatabaseDocChange.html" data-type="entity-link" >DatabaseDocChange</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DatabaseRules.html" data-type="entity-link" >DatabaseRules</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DataSourceConfig.html" data-type="entity-link" >DataSourceConfig&lt;C extends object &#x3D; Record&lt;string, unknown&gt;&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DateRangeDatabaseValue.html" data-type="entity-link" >DateRangeDatabaseValue</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DateRangeFilterConfig.html" data-type="entity-link" >DateRangeFilterConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DateRangeFilterConfigOption.html" data-type="entity-link" >DateRangeFilterConfigOption</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DateRangeValue.html" data-type="entity-link" >DateRangeValue</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DbConfig.html" data-type="entity-link" >DbConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DefaultValueConfig.html" data-type="entity-link" >DefaultValueConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DefaultValueConfigDynamic.html" data-type="entity-link" >DefaultValueConfigDynamic</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DefaultValueConfigInheritedField.html" data-type="entity-link" >DefaultValueConfigInheritedField</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DefaultValueConfigStatic.html" data-type="entity-link" >DefaultValueConfigStatic</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DetailsComponentData.html" data-type="entity-link" >DetailsComponentData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DialogRow.html" data-type="entity-link" >DialogRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DialogViewData.html" data-type="entity-link" >DialogViewData&lt;T &#x3D; any&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DiffRow.html" data-type="entity-link" >DiffRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DiscreteColumnMappingAdditional.html" data-type="entity-link" >DiscreteColumnMappingAdditional</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DisplayConditionDialogOptions.html" data-type="entity-link" >DisplayConditionDialogOptions</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DuplicatePair.html" data-type="entity-link" >DuplicatePair</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DynamicComponentConfig.html" data-type="entity-link" >DynamicComponentConfig&lt;T &#x3D; any&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DynamicFormControlComponent.html" data-type="entity-link" >DynamicFormControlComponent&lt;T&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EditComponent.html" data-type="entity-link" >EditComponent</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EditConditionConfig.html" data-type="entity-link" >EditConditionConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EditProgressDashboardComponentData.html" data-type="entity-link" >EditProgressDashboardComponentData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmailTemplateSelectionDialogData.html" data-type="entity-link" >EmailTemplateSelectionDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmailTemplateSelectionResult.html" data-type="entity-link" >EmailTemplateSelectionResult</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmbeddedArrayDataConfig.html" data-type="entity-link" >EmbeddedArrayDataConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmbeddedEntityContext.html" data-type="entity-link" >EmbeddedEntityContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmbeddedFieldRef.html" data-type="entity-link" >EmbeddedFieldRef</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmptyDefaultValueHint.html" data-type="entity-link" >EmptyDefaultValueHint</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EnteredValue.html" data-type="entity-link" >EnteredValue</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntitiesTableSelectionContext.html" data-type="entity-link" >EntitiesTableSelectionContext&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntitiesTableSortContext.html" data-type="entity-link" >EntitiesTableSortContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityAction.html" data-type="entity-link" >EntityAction</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityActionGroup.html" data-type="entity-link" >EntityActionGroup</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityAdditional.html" data-type="entity-link" >EntityAdditional</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityBlockConfig.html" data-type="entity-link" >EntityBlockConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityConfig.html" data-type="entity-link" >EntityConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityCountDashboardConfig.html" data-type="entity-link" >EntityCountDashboardConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityCountDashboardConfig-1.html" data-type="entity-link" >EntityCountDashboardConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityDetailsConfig.html" data-type="entity-link" >EntityDetailsConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityForm.html" data-type="entity-link" >EntityForm&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityListConfig.html" data-type="entity-link" >EntityListConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityMatchCriterion.html" data-type="entity-link" >EntityMatchCriterion</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityMenuItem.html" data-type="entity-link" >EntityMenuItem</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityNotificationContext.html" data-type="entity-link" >EntityNotificationContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityPage.html" data-type="entity-link" >EntityPage&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityPropertyMap.html" data-type="entity-link" >EntityPropertyMap</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityPropertyPair.html" data-type="entity-link" >EntityPropertyPair</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntitySchemaField.html" data-type="entity-link" >EntitySchemaField</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityWithBirthday.html" data-type="entity-link" >EntityWithBirthday</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EntityWithRecentNoteInfo.html" data-type="entity-link" >EntityWithRecentNoteInfo</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EscoSkillDto.html" data-type="entity-link" >EscoSkillDto</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EscoSkillResponseDto.html" data-type="entity-link" >EscoSkillResponseDto</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EventTypeConfig.html" data-type="entity-link" >EventTypeConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EventTypeSettings.html" data-type="entity-link" >EventTypeSettings</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExportColumnConfig.html" data-type="entity-link" >ExportColumnConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExportColumnMapping.html" data-type="entity-link" >ExportColumnMapping&lt;EntityType &#x3D; any&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExportColumnResolver.html" data-type="entity-link" >ExportColumnResolver</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExportContext.html" data-type="entity-link" >ExportContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExportDialogData.html" data-type="entity-link" >ExportDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExportingReport.html" data-type="entity-link" >ExportingReport</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExportRow.html" data-type="entity-link" >ExportRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExtendedAlertConfig.html" data-type="entity-link" >ExtendedAlertConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExternalProfile.html" data-type="entity-link" >ExternalProfile</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExternalProfileLinkConfig.html" data-type="entity-link" >ExternalProfileLinkConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExternalProfileResponseDto.html" data-type="entity-link" >ExternalProfileResponseDto&lt;T &#x3D; ExternalProfile&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExternalProfileSearchParams.html" data-type="entity-link" >ExternalProfileSearchParams</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExternalSkill.html" data-type="entity-link" >ExternalSkill</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FeatureActionPermission.html" data-type="entity-link" >FeatureActionPermission</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FeatureFlag.html" data-type="entity-link" >FeatureFlag</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FeaturePermissionDialogData.html" data-type="entity-link" >FeaturePermissionDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FeaturePermissionRows.html" data-type="entity-link" >FeaturePermissionRows</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FeaturePermissionState.html" data-type="entity-link" >FeaturePermissionState</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FieldChange.html" data-type="entity-link" >FieldChange</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FieldDecision.html" data-type="entity-link" >FieldDecision</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FieldGroup.html" data-type="entity-link" >FieldGroup</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FileFieldConfig.html" data-type="entity-link" >FileFieldConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FilterOverlayData.html" data-type="entity-link" >FilterOverlayData&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FilterSelectionOption.html" data-type="entity-link" >FilterSelectionOption&lt;T&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FirebaseConfiguration.html" data-type="entity-link" >FirebaseConfiguration</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FixedDateRangeOption.html" data-type="entity-link" >FixedDateRangeOption</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FlattenedReportRow.html" data-type="entity-link" >FlattenedReportRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FlatTreeAdapter.html" data-type="entity-link" >FlatTreeAdapter&lt;T&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FlatTreeOptions.html" data-type="entity-link" >FlatTreeOptions</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FlatTreeRow.html" data-type="entity-link" >FlatTreeRow&lt;T&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FormConfig.html" data-type="entity-link" >FormConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FormFieldConfig.html" data-type="entity-link" >FormFieldConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/FullDefaultValueHint.html" data-type="entity-link" >FullDefaultValueHint</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/GeoLocation.html" data-type="entity-link" >GeoLocation</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/GeoResult.html" data-type="entity-link" >GeoResult</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/GroupByDescription.html" data-type="entity-link" >GroupByDescription</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/GroupConfig.html" data-type="entity-link" >GroupConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/GroupCountRow.html" data-type="entity-link" >GroupCountRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/HasOrdinal.html" data-type="entity-link" >HasOrdinal</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/HierarchyMenuOption.html" data-type="entity-link" >HierarchyMenuOption</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/HierarchyOptions.html" data-type="entity-link" >HierarchyOptions&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/HierarchyRow.html" data-type="entity-link" >HierarchyRow&lt;T extends Entity &#x3D; Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/HierarchyView.html" data-type="entity-link" >HierarchyView&lt;T extends Entity &#x3D; Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ImportAdditionalSettings.html" data-type="entity-link" >ImportAdditionalSettings</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ImportantNotesDashboardSettingsConfig.html" data-type="entity-link" >ImportantNotesDashboardSettingsConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ImportCellError.html" data-type="entity-link" >ImportCellError</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ImportDataChange.html" data-type="entity-link" >ImportDataChange</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ImportDialogData.html" data-type="entity-link" >ImportDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ImportDialogResult.html" data-type="entity-link" >ImportDialogResult</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ImportExistingSettings.html" data-type="entity-link" >ImportExistingSettings</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ImportSettings.html" data-type="entity-link" >ImportSettings</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ImportTransformationResult.html" data-type="entity-link" >ImportTransformationResult</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/IndexedQuery.html" data-type="entity-link" >IndexedQuery</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InheritanceOption.html" data-type="entity-link" >InheritanceOption</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InheritedFieldRule.html" data-type="entity-link" >InheritedFieldRule</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InheritedValueState.html" data-type="entity-link" >InheritedValueState</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InnerExportField.html" data-type="entity-link" >InnerExportField</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/InteractionType.html" data-type="entity-link" >InteractionType</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LegacyNoteField.html" data-type="entity-link" >LegacyNoteField</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LinkedRecordsSource.html" data-type="entity-link" >LinkedRecordsSource</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LinkedTypeFields.html" data-type="entity-link" >LinkedTypeFields</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LinkExternalProfileDialogData.html" data-type="entity-link" >LinkExternalProfileDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LinkIndex.html" data-type="entity-link" >LinkIndex</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LoadedFirebase.html" data-type="entity-link" >LoadedFirebase</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LoadedRoles.html" data-type="entity-link" >LoadedRoles</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LoadRecordConfig.html" data-type="entity-link" >LoadRecordConfig&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LocationImportConfig.html" data-type="entity-link" >LocationImportConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LongTextFieldConfig.html" data-type="entity-link" >LongTextFieldConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MapConfig.html" data-type="entity-link" >MapConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MappingDialogData.html" data-type="entity-link" >MappingDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MapPopupConfig.html" data-type="entity-link" >MapPopupConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MarkdownPageConfig.html" data-type="entity-link" >MarkdownPageConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MatchingEntitiesConfig.html" data-type="entity-link" >MatchingEntitiesConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MatchingSide.html" data-type="entity-link" >MatchingSide</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MatchingSideConfig.html" data-type="entity-link" >MatchingSideConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MatrixCell.html" data-type="entity-link" >MatrixCell</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MatrixModel.html" data-type="entity-link" >MatrixModel</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MatrixRow.html" data-type="entity-link" >MatrixRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MenuItem.html" data-type="entity-link" >MenuItem</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MenuItemForAdminUi.html" data-type="entity-link" >MenuItemForAdminUi</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MergeDialogResult.html" data-type="entity-link" >MergeDialogResult&lt;E extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MouseSelectionInput.html" data-type="entity-link" >MouseSelectionInput&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/MouseSelectionUpdate.html" data-type="entity-link" >MouseSelectionUpdate&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/NavigationMenuConfig.html" data-type="entity-link" >NavigationMenuConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/NestedRecord.html" data-type="entity-link" >NestedRecord</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/NewMatchAction.html" data-type="entity-link" >NewMatchAction</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/NewValue.html" data-type="entity-link" >NewValue</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/NoteDetailsConfig.html" data-type="entity-link" >NoteDetailsConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/NotesDashboardConfig.html" data-type="entity-link" >NotesDashboardConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/NotesDashboardSettingsConfig.html" data-type="entity-link" >NotesDashboardSettingsConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/OfferedRecordsToggles.html" data-type="entity-link" >OfferedRecordsToggles</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/OperationMeta.html" data-type="entity-link" >OperationMeta</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Panel.html" data-type="entity-link" >Panel</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PanelComponent.html" data-type="entity-link" >PanelComponent</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PanelConfig.html" data-type="entity-link" >PanelConfig&lt;T &#x3D; any&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ParentRange.html" data-type="entity-link" >ParentRange</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ParentRangeOption.html" data-type="entity-link" >ParentRangeOption</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ParsedConditions.html" data-type="entity-link" >ParsedConditions</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ParsedData.html" data-type="entity-link" >ParsedData&lt;T &#x3D; any[]&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ParsedJWT.html" data-type="entity-link" >ParsedJWT</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PermissionCell.html" data-type="entity-link" >PermissionCell</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PermissionCellState.html" data-type="entity-link" >PermissionCellState</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PlaceholderData.html" data-type="entity-link" >PlaceholderData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PlaceholderReference.html" data-type="entity-link" >PlaceholderReference</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PlannedAction.html" data-type="entity-link" >PlannedAction</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PrebuiltFilterConfig.html" data-type="entity-link" >PrebuiltFilterConfig&lt;T&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PrefilledValue.html" data-type="entity-link" >PrefilledValue</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PrimaryActionConfig.html" data-type="entity-link" >PrimaryActionConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ProgressDashboardPart.html" data-type="entity-link" >ProgressDashboardPart</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PublicFormEntityFormConfig.html" data-type="entity-link" >PublicFormEntityFormConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PublicFormEntry.html" data-type="entity-link" >PublicFormEntry</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PWAInstallChoice.html" data-type="entity-link" >PWAInstallChoice</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/QueuedChange.html" data-type="entity-link" >QueuedChange</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RawAuditDoc.html" data-type="entity-link" >RawAuditDoc</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RecordMatching.html" data-type="entity-link" >RecordMatching</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RelatedEmbeddedFieldConfig.html" data-type="entity-link" >RelatedEmbeddedFieldConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RelatedEntitiesComponentConfig.html" data-type="entity-link" >RelatedEntitiesComponentConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RelatedRecordsOption.html" data-type="entity-link" >RelatedRecordsOption</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RelatedRecordsResult.html" data-type="entity-link" >RelatedRecordsResult</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RelatedRecordsRow.html" data-type="entity-link" >RelatedRecordsRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ReportCalculation.html" data-type="entity-link" >ReportCalculation</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ReportData.html" data-type="entity-link" >ReportData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ReportDefinitionDto.html" data-type="entity-link" >ReportDefinitionDto</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ReportDefinitionUiNode.html" data-type="entity-link" >ReportDefinitionUiNode</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ReportRow.html" data-type="entity-link" >ReportRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ReservedRoleInfo.html" data-type="entity-link" >ReservedRoleInfo</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ResolveContext.html" data-type="entity-link" >ResolveContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ResolveRelationsOptions.html" data-type="entity-link" >ResolveRelationsOptions</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Role.html" data-type="entity-link" >Role</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RoleFeaturePermission.html" data-type="entity-link" >RoleFeaturePermission</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RoleFeaturePermissionUpdate.html" data-type="entity-link" >RoleFeaturePermissionUpdate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RolePermissionRow.html" data-type="entity-link" >RolePermissionRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RoleWithPermissions.html" data-type="entity-link" >RoleWithPermissions</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RowOptions.html" data-type="entity-link" >RowOptions</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RuleFragment.html" data-type="entity-link" >RuleFragment</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RuleWithConditions.html" data-type="entity-link" >RuleWithConditions</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SchemaContext.html" data-type="entity-link" >SchemaContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SchemaEmbedArrayDialogData.html" data-type="entity-link" >SchemaEmbedArrayDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SchemaEmbedArrayEntryDialogData.html" data-type="entity-link" >SchemaEmbedArrayEntryDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SchemaEmbedDatatypeAdditional.html" data-type="entity-link" >SchemaEmbedDatatypeAdditional</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SelectableOption.html" data-type="entity-link" >SelectableOption&lt;O, V&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SentryBreadcrumbHint.html" data-type="entity-link" >SentryBreadcrumbHint</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SessionInfo.html" data-type="entity-link" >SessionInfo</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SetupWizardConfig.html" data-type="entity-link" >SetupWizardConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SetupWizardStep.html" data-type="entity-link" >SetupWizardStep</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SheetInfo.html" data-type="entity-link" >SheetInfo</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ShortcutDashboardConfig.html" data-type="entity-link" >ShortcutDashboardConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SimpleDropdownValue.html" data-type="entity-link" >SimpleDropdownValue</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SqlReport.html" data-type="entity-link" >SqlReport</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SqlReportRow.html" data-type="entity-link" >SqlReportRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/StartingChange.html" data-type="entity-link" >StartingChange</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TemplateExportComplement.html" data-type="entity-link" >TemplateExportComplement</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TemplateExportRelatedRecords.html" data-type="entity-link" >TemplateExportRelatedRecords</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TemplateExportResult.html" data-type="entity-link" >TemplateExportResult</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TemplateRenderRequestDto.html" data-type="entity-link" >TemplateRenderRequestDto</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TemplateUploadResponseDto.html" data-type="entity-link" >TemplateUploadResponseDto</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TodoCompletion.html" data-type="entity-link" >TodoCompletion</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TranslationRow.html" data-type="entity-link" >TranslationRow</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TriggerChange.html" data-type="entity-link" >TriggerChange</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TriggerWithChanges.html" data-type="entity-link" >TriggerWithChanges</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TypedErrorOptions.html" data-type="entity-link" >TypedErrorOptions</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UniquePropertyValidatorConfig.html" data-type="entity-link" >UniquePropertyValidatorConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UnresolvedEntityStub.html" data-type="entity-link" >UnresolvedEntityStub</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UpdatedEntity.html" data-type="entity-link" >UpdatedEntity&lt;T extends Entity&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UpdateGroup.html" data-type="entity-link" >UpdateGroup</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UsageAnalyticsConfig.html" data-type="entity-link" >UsageAnalyticsConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UseCaseOption.html" data-type="entity-link" >UseCaseOption</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserAccount.html" data-type="entity-link" >UserAccount</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserDetailsAction.html" data-type="entity-link" >UserDetailsAction</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserDetailsDialogData.html" data-type="entity-link" >UserDetailsDialogData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserEntry.html" data-type="entity-link" >UserEntry</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserProfilesToKeep.html" data-type="entity-link" >UserProfilesToKeep</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserSessionRedirectDto.html" data-type="entity-link" >UserSessionRedirectDto</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ValidatorContext.html" data-type="entity-link" >ValidatorContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ValidatorSettingInputs.html" data-type="entity-link" >ValidatorSettingInputs&lt;T &#x3D; unknown&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ViewConfig.html" data-type="entity-link" >ViewConfig&lt;T &#x3D; any&gt;</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ViewDistanceConfig.html" data-type="entity-link" >ViewDistanceConfig</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ViewResponse.html" data-type="entity-link" >ViewResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/WatchedInheritedValue.html" data-type="entity-link" >WatchedInheritedValue</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/WidgetOption.html" data-type="entity-link" >WidgetOption</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/WithinParentConfig.html" data-type="entity-link" >WithinParentConfig</a>
                            </li>
                        </ul>
                    </li>
                        <li class="chapter">
                            <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#pipes-links"' :
                                'data-bs-target="#xs-pipes-links"' }>
                                <span class="icon ion-md-funnel"></span>
                                <span>Pipes</span>
                                <span class="icon ion-ios-arrow-down"></span>
                            </div>
                            <ul class="links collapse " ${ isNormalMode ? 'id="pipes-links"' : 'id="xs-pipes-links"' }>
                                <li class="link">
                                    <a href="pipes/AblePipe.html" data-type="entity-link" >AblePipe</a>
                                </li>
                                <li class="link">
                                    <a href="pipes/CustomDatePipe.html" data-type="entity-link" >CustomDatePipe</a>
                                </li>
                                <li class="link">
                                    <a href="pipes/DynamicComponentPipe.html" data-type="entity-link" >DynamicComponentPipe</a>
                                </li>
                                <li class="link">
                                    <a href="pipes/EntityFieldLabelPipe.html" data-type="entity-link" >EntityFieldLabelPipe</a>
                                </li>
                                <li class="link">
                                    <a href="pipes/EntityFunctionPipe.html" data-type="entity-link" >EntityFunctionPipe</a>
                                </li>
                                <li class="link">
                                    <a href="pipes/EntityTypeLabelPipe.html" data-type="entity-link" >EntityTypeLabelPipe</a>
                                </li>
                                <li class="link">
                                    <a href="pipes/EntityTypePipe.html" data-type="entity-link" >EntityTypePipe</a>
                                </li>
                                <li class="link">
                                    <a href="pipes/FlattenArrayPipe.html" data-type="entity-link" >FlattenArrayPipe</a>
                                </li>
                                <li class="link">
                                    <a href="pipes/LocaleTextPipe.html" data-type="entity-link" >LocaleTextPipe</a>
                                </li>
                                <li class="link">
                                    <a href="pipes/NotificationTimePipe.html" data-type="entity-link" >NotificationTimePipe</a>
                                </li>
                            </ul>
                        </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#miscellaneous-links"'
                            : 'data-bs-target="#xs-miscellaneous-links"' }>
                            <span class="icon ion-ios-cube"></span>
                            <span>Miscellaneous</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="miscellaneous-links"' : 'id="xs-miscellaneous-links"' }>
                            <li class="link">
                                <a href="miscellaneous/enumerations.html" data-type="entity-link">Enums</a>
                            </li>
                            <li class="link">
                                <a href="miscellaneous/functions.html" data-type="entity-link">Functions</a>
                            </li>
                            <li class="link">
                                <a href="miscellaneous/typealiases.html" data-type="entity-link">Type aliases</a>
                            </li>
                            <li class="link">
                                <a href="miscellaneous/variables.html" data-type="entity-link">Variables</a>
                            </li>
                        </ul>
                    </li>
                        <li class="chapter">
                            <a data-type="chapter-link" href="routes.html"><span class="icon ion-ios-git-branch"></span>Routes</a>
                        </li>
                    <li class="chapter">
                        <a data-type="chapter-link" href="coverage.html"><span class="icon ion-ios-stats"></span>Documentation coverage</a>
                    </li>
                    <li class="divider"></li>
                    <li class="copyright">
                        Documentation generated using <a href="https://compodoc.app/" target="_blank" rel="noopener noreferrer">
                            <img data-src="images/compodoc-vectorise.png" class="img-responsive" data-type="compodoc-logo">
                        </a>
                    </li>
            </ul>
        </nav>
        `);
        this.innerHTML = tp.strings;
    }
});

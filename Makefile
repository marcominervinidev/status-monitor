.PHONY: help test test-services/api test-services/checker test-services/notifier test-services/scheduler test-tests/fixtures/dummy-target test-web hooks-install

help: ## Shows this list
	@grep '^[a-z].*## ' Makefile | sed 's/:.*##/ -/'

test-services/api: ## Executes the unit test for services/api
	cd services/api && npm run test

test-services/checker: ## Executes the unit test for services/checker
	cd services/checker && npm run test

test-services/notifier: ## Executes the unit test for services/notifier
	cd services/notifier && npm run test

test-services/scheduler: ## Executes the unit test for services/scheduler
	cd services/scheduler && npm run test

test-tests/fixtures/dummy-target: ## Executes the unit test for tests/fixtures/dummy-target
	cd tests/fixtures/dummy-target && npm run test

test-web: ## Executes the unit test for web
	cd web && npm run test

test: test-services/api test-services/checker test-services/notifier test-services/scheduler test-tests/fixtures/dummy-target test-web ## Executes the unit test for all services

hooks-install: ## Installs the git hooks
	lefthook install
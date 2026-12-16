require 'xcodeproj'
require 'fileutils'
root = File.expand_path('../..', __dir__)
out = File.join(root, 'qa-storekit-project')
FileUtils.mkdir_p(out)
project = Xcodeproj::Project.new(File.join(out, 'IQStoreKitQA.xcodeproj'))
host = project.new_target(:application, 'IQStoreKitHost', :ios, '17.0')
tests = project.new_target(:unit_test_bundle, 'IQStoreKitTests', :ios, '17.0')
tests.add_dependency(host)
[host, tests].each do |target|
  target.build_configurations.each do |config|
    config.build_settings['SWIFT_VERSION'] = '5.9'
    config.build_settings['GENERATE_INFOPLIST_FILE'] = 'YES'
    config.build_settings['CODE_SIGNING_ALLOWED'] = 'NO'
    config.build_settings['TARGETED_DEVICE_FAMILY'] = '1'
    config.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = "com.psychotechniplus.storekit.qa.#{target.name}"
  end
end
host.build_configurations.each do |config|
  config.build_settings['INFOPLIST_KEY_UILaunchScreen_Generation'] = 'YES'
end
tests.build_configurations.each do |config|
  config.build_settings['TEST_HOST'] = '$(BUILT_PRODUCTS_DIR)/IQStoreKitHost.app/IQStoreKitHost'
  config.build_settings['BUNDLE_LOADER'] = '$(TEST_HOST)'
end
host.add_file_references([project.main_group.new_file(File.join(__dir__, 'Host.swift'))])
['IQStoreKitTests.swift', '../../modules/iq-storekit/ios/IQStoreService.swift', '../../modules/iq-storekit/ios/IQStorePolicy.swift'].each do |source|
  tests.add_file_references([project.main_group.new_file(File.expand_path(source, __dir__))])
end
config = project.main_group.new_file(File.join(__dir__, 'IQProducts.storekit'))
tests.resources_build_phase.add_file_reference(config)
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(host)
scheme.add_build_target(tests)
scheme.add_test_target(tests)
scheme.set_launch_target(host)
scheme.test_action.build_configuration = 'Debug'
scheme.save_as(project.path, 'IQStoreKitQA', true)
project.save

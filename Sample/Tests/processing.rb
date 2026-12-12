require_relative "../Ruby/quickstart"

app = "11111111-1111-4111-8111-111111111111"
key = "22222222-2222-4222-8222-222222222222"
[[app], [app, "bad"], ["bad", key]].each do |args|
  begin
    create_request("process-application", args)
    raise "Accepted invalid arguments"
  rescue SampleError
    next
  end
end
2.times do
  expected = ["POST", "/api/Application/process-application/#{app}", { "requestId" => key }]
  raise "Unexpected processing request" unless create_request("process-application", [app, key]) == expected
end
